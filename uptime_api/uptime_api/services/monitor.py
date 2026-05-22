import asyncio
import json
import os
import smtplib
import socket
import ssl
import time
import struct
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional
from urllib.parse import urlparse

from dateutil.rrule import rrulestr

import httpx
from sqlalchemy import delete, func, select

from uptime_api.database.engine import AsyncSessionLocal
from uptime_api.utils.ssrf import validate_webhook_url
from uptime_api.database.models import (
    AlertORM,
    AlertRuleORM,
    AlertSilenceORM,
    CheckLocationORM,
    CheckORM,
    EscalationPolicyORM,
    EventORM,
    IncidentORM,
    MaintenanceWindowORM,
    ServiceORM,
    SettingsORM,
    StatusPageORM,
    StatusPageSubscriberORM,
)

BR_TZ = timezone(timedelta(hours=-3))

DOWN_FAILURE_THRESHOLD = 3
SSL_CHECK_INTERVAL = 3600
DOMAIN_CHECK_INTERVAL = 86400  # once a day


# =========================================================
# SNAPSHOTS
# =========================================================
@dataclass
class ServiceSnapshot:
    id: int
    url: str
    status: str
    failure_count: int
    paused: bool
    monitor_type: str
    tcp_port: Optional[int]
    method: str
    expected_status_codes: list
    keyword: Optional[str]
    request_headers: dict
    request_body: Optional[str]
    timeout: int
    max_retries: int
    up_latency: int
    degraded_latency: int
    check_interval: int
    last_check: Optional[datetime]
    ssl_last_checked: Optional[datetime]
    domain_last_checked: Optional[datetime]
    slack_webhook_url: Optional[str]
    discord_webhook_url: Optional[str]
    teams_webhook_url: Optional[str]
    dns_record_type: str = "A"
    dns_expected_ip: Optional[str] = None
    ssl_alert_threshold: int = 30
    last_ping: Optional[datetime] = None
    min_locations_down: int = 1


@dataclass
class SettingsSnapshot:
    check_interval: int = 10
    timeout: int = 5
    max_retries: int = 3
    up_latency: int = 200
    degraded_latency: int = 800
    webhook_url: str = ""
    notify_down: bool = True
    notify_degraded: bool = True
    notify_recovery: bool = True
    slack_webhook_url: str = ""
    discord_webhook_url: str = ""
    teams_webhook_url: str = ""
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    pagerduty_key: str = ""
    opsgenie_key: str = ""
    webhook_template: str = ""
    enable_anomaly_detection: bool = False
    global_blackout: bool = False
    notify_email: str = ""
    weekly_report_enabled: bool = False
    screenshot_on_failure: bool = False


# =========================================================
# HELPERS
# =========================================================
def _eff(a, b):
    return a if a is not None else b


def _find_escalation_policy(policies, service_id: int):
    """Return the most specific enabled policy: service-level first, then global."""
    for p in policies:
        if p.service_id == service_id and p.steps:
            return p
    for p in policies:
        if p.service_id is None and p.steps:
            return p
    return None


def _due_for_check(snap: ServiceSnapshot, now: datetime) -> bool:
    if snap.paused:
        return False
    if snap.last_check is None:
        return True
    elapsed = (now - snap.last_check).total_seconds()
    return elapsed >= snap.check_interval


def _get_alert_rule(rules, service_id: int):
    """Return the most specific enabled rule for a service (service-level beats global)."""
    for r in rules:
        if r["service_id"] == service_id:
            return r
    for r in rules:
        if r["service_id"] is None:
            return r
    return None


def _is_silenced(silences, service_id: int, now: datetime) -> bool:
    now_utc = now.astimezone(timezone.utc)
    for s in silences:
        if s["service_id"] is not None and s["service_id"] != service_id:
            continue
        start = s["starts_at"] if s["starts_at"].tzinfo else s["starts_at"].replace(tzinfo=timezone.utc)
        if start > now_utc:
            continue
        if s["ends_at"] is not None:
            end = s["ends_at"] if s["ends_at"].tzinfo else s["ends_at"].replace(tzinfo=timezone.utc)
            if now_utc > end:
                continue
        return True
    return False


def _is_in_maintenance(windows, service_id: int, now: datetime) -> bool:
    now_utc = now.astimezone(timezone.utc)
    for w in windows:
        if w.service_id != service_id:
            continue
        start = w.start_at if w.start_at.tzinfo else w.start_at.replace(tzinfo=timezone.utc)
        end = w.end_at if w.end_at.tzinfo else w.end_at.replace(tzinfo=timezone.utc)
        if start <= now_utc <= end:
            return True
    return False


# =========================================================
# NOTIFICATIONS
# =========================================================
def _render_webhook_template(template: str, vars: dict) -> dict:
    """Substitute {{variable}} placeholders in a JSON template string.

    Values are JSON-encoded (special chars escaped) before substitution so
    that quotes, newlines, or backslashes in service URLs / status strings
    cannot break the JSON structure of the template.
    """
    rendered = template
    for key, value in vars.items():
        # json.dumps produces '"escaped_value"'; strip outer quotes to get
        # just the safely-escaped content for inline substitution.
        safe = json.dumps(str(value))[1:-1]
        rendered = rendered.replace("{{" + key + "}}", safe)
    try:
        return json.loads(rendered)
    except json.JSONDecodeError:
        return vars


async def _send_webhook(url: str, payload: dict):
    if not url:
        return
    try:
        validate_webhook_url(url)
    except ValueError:
        return
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            await client.post(url, json=payload)
    except Exception:
        pass


async def _send_telegram(token: str, chat_id: str, text: str):
    if not token or not chat_id:
        return
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            await client.post(url, json={"chat_id": chat_id, "text": text, "parse_mode": "Markdown"})
    except Exception:
        pass


async def _send_pagerduty(routing_key: str, service_id: int, service_url: str,
                          new_status: str, prev_status: str):
    if not routing_key:
        return
    dedup_key = f"uptime-service-{service_id}"
    if new_status == "UP":
        body = {"routing_key": routing_key, "event_action": "resolve", "dedup_key": dedup_key}
    else:
        severity = "critical" if new_status == "DOWN" else "warning"
        body = {
            "routing_key": routing_key,
            "event_action": "trigger",
            "dedup_key": dedup_key,
            "payload": {
                "summary": f"Service {new_status}: {service_url}",
                "severity": severity,
                "source": "uptime-monitor",
                "component": service_url,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "custom_details": {"previous_status": prev_status},
            },
        }
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            await client.post("https://events.pagerduty.com/v2/enqueue", json=body)
    except Exception:
        pass


async def _send_opsgenie(api_key: str, service_id: int, service_url: str,
                         new_status: str, prev_status: str):
    if not api_key:
        return
    alias = f"uptime-service-{service_id}"
    headers = {"Authorization": f"GenieKey {api_key}", "Content-Type": "application/json"}
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            if new_status == "UP":
                await client.post(
                    f"https://api.opsgenie.com/v2/alerts/{alias}/close",
                    headers=headers,
                    params={"identifierType": "alias"},
                    json={"note": f"Recovered — previous status: {prev_status}"},
                )
            else:
                priority = "P1" if new_status == "DOWN" else "P3"
                await client.post(
                    "https://api.opsgenie.com/v2/alerts",
                    headers=headers,
                    json={
                        "message": f"Service {new_status}: {service_url}",
                        "alias": alias,
                        "description": f"{service_url} changed from {prev_status} to {new_status}.",
                        "priority": priority,
                        "source": "uptime-monitor",
                        "tags": [new_status],
                    },
                )
    except Exception:
        pass


def _send_email_sync(to: str, subject: str, body: str) -> None:
    host = os.getenv("SMTP_HOST", "")
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER", "")
    password = os.getenv("SMTP_PASS", "")
    from_addr = os.getenv("SMTP_FROM", user) or user

    if not host or not to:
        return

    msg = MIMEText(body, "plain", "utf-8")
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = to

    with smtplib.SMTP(host, port, timeout=10) as server:
        server.ehlo()
        server.starttls()
        if user and password:
            server.login(user, password)
        server.sendmail(from_addr, [to], msg.as_string())


async def _send_email(to: str, subject: str, body: str) -> None:
    if not to:
        return
    try:
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, _send_email_sync, to, subject, body)
    except Exception as exc:
        print(f"[monitor] Email send error: {exc}")


async def _notify(snap: ServiceSnapshot, g: SettingsSnapshot,
                  prev_status: str, new_status: str):
    if prev_status == new_status:
        return

    is_down = new_status == "DOWN"
    is_degraded = new_status == "DEGRADED"
    is_recovery = new_status == "UP" and prev_status in ("DOWN", "DEGRADED")

    if is_down and not g.notify_down:
        return
    if is_degraded and not g.notify_degraded:
        return
    if is_recovery and not g.notify_recovery:
        return

    color_map = {"DOWN": "#ef4444", "DEGRADED": "#f59e0b", "UP": "#22c55e"}
    color = color_map.get(new_status, "#6b7280")
    emoji = {"DOWN": "🔴", "DEGRADED": "🟡", "UP": "🟢"}.get(new_status, "⚪")
    msg = f"{emoji} **{snap.url}** is now **{new_status}**"

    # Generic webhook
    webhook_url = g.webhook_url
    if webhook_url:
        default_payload = {
            "service_id": snap.id,
            "url": snap.url,
            "status": new_status,
            "previous_status": prev_status,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        payload = _render_webhook_template(g.webhook_template, default_payload) if g.webhook_template else default_payload
        await _send_webhook(webhook_url, payload)

    # Slack
    slack_url = snap.slack_webhook_url or g.slack_webhook_url
    if slack_url:
        await _send_webhook(slack_url, {
            "text": f"{emoji} *{snap.url}* is now *{new_status}*",
            "attachments": [{"color": color, "text": f"Previous: {prev_status}"}],
        })

    # Discord
    discord_url = snap.discord_webhook_url or g.discord_webhook_url
    if discord_url:
        await _send_webhook(discord_url, {
            "embeds": [{
                "title": f"{emoji} Service status changed",
                "description": msg,
                "color": int(color.lstrip("#"), 16),
                "fields": [{"name": "Previous", "value": prev_status, "inline": True},
                           {"name": "Current", "value": new_status, "inline": True}],
            }]
        })

    # Microsoft Teams
    teams_url = snap.teams_webhook_url or g.teams_webhook_url
    if teams_url:
        theme_color = color.lstrip("#")
        await _send_webhook(teams_url, {
            "@type": "MessageCard",
            "@context": "https://schema.org/extensions",
            "summary": f"Service {new_status}: {snap.url}",
            "themeColor": theme_color,
            "sections": [{
                "activityTitle": f"{emoji} Service status changed",
                "activitySubtitle": snap.url,
                "facts": [
                    {"name": "Previous Status", "value": prev_status},
                    {"name": "Current Status", "value": new_status},
                    {"name": "Time", "value": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")},
                ],
            }],
        })

    # Telegram
    if g.telegram_bot_token and g.telegram_chat_id:
        tg_text = (
            f"{emoji} *Service status changed*\n"
            f"URL: `{snap.url}`\n"
            f"Previous: {prev_status} → Current: *{new_status}*\n"
            f"Time: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}"
        )
        await _send_telegram(g.telegram_bot_token, g.telegram_chat_id, tg_text)

    # PagerDuty
    if g.pagerduty_key:
        await _send_pagerduty(g.pagerduty_key, snap.id, snap.url, new_status, prev_status)

    # OpsGenie
    if g.opsgenie_key:
        await _send_opsgenie(g.opsgenie_key, snap.id, snap.url, new_status, prev_status)

    # Email
    if g.notify_email:
        subject = f"[Uptime] {snap.url} is now {new_status}"
        body = (
            f"Service status changed\n\n"
            f"URL:      {snap.url}\n"
            f"Status:   {new_status}\n"
            f"Previous: {prev_status}\n"
            f"Time:     {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}\n"
        )
        await _send_email(g.notify_email, subject, body)


async def _notify_ssl_expiry(snap: ServiceSnapshot, g: SettingsSnapshot, days_left: int):
    emoji = "🔴" if days_left <= 0 else "🟠"
    status_txt = "has EXPIRED" if days_left <= 0 else f"expires in {days_left} day{'s' if days_left != 1 else ''}"
    msg = f"{emoji} SSL certificate for **{snap.url}** {status_txt}"

    webhook_url = g.webhook_url
    if webhook_url:
        await _send_webhook(webhook_url, {
            "service_id": snap.id, "url": snap.url,
            "type": "SSL_EXPIRY", "days_left": days_left,
        })

    slack_url = snap.slack_webhook_url or g.slack_webhook_url
    if slack_url:
        await _send_webhook(slack_url, {
            "text": f"{emoji} SSL certificate for *{snap.url}* {status_txt}",
        })

    discord_url = snap.discord_webhook_url or g.discord_webhook_url
    if discord_url:
        color = 0xEF4444 if days_left <= 0 else 0xF97316
        await _send_webhook(discord_url, {
            "embeds": [{
                "title": f"{emoji} SSL Certificate Warning",
                "description": msg,
                "color": color,
                "fields": [{"name": "Days left", "value": str(days_left), "inline": True}],
            }]
        })

    # Microsoft Teams
    teams_url = snap.teams_webhook_url or g.teams_webhook_url
    if teams_url:
        theme_color = "EF4444" if days_left <= 0 else "F97316"
        await _send_webhook(teams_url, {
            "@type": "MessageCard",
            "@context": "https://schema.org/extensions",
            "summary": f"SSL Certificate Warning: {snap.url}",
            "themeColor": theme_color,
            "sections": [{
                "activityTitle": f"{emoji} SSL Certificate Warning",
                "activitySubtitle": snap.url,
                "facts": [
                    {"name": "Status", "value": status_txt},
                    {"name": "Days Left", "value": str(days_left)},
                    {"name": "Time", "value": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")},
                ],
            }],
        })

    # Telegram
    if g.telegram_bot_token and g.telegram_chat_id:
        tg_text = (
            f"{emoji} *SSL Certificate Warning*\n"
            f"URL: `{snap.url}`\n"
            f"Status: {status_txt}\n"
            f"Days left: {days_left}\n"
            f"Time: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}"
        )
        await _send_telegram(g.telegram_bot_token, g.telegram_chat_id, tg_text)

    # Email
    if g.notify_email:
        subject = f"[Uptime] SSL certificate for {snap.url} {status_txt}"
        body = (
            f"SSL Certificate Warning\n\n"
            f"URL:       {snap.url}\n"
            f"Status:    {status_txt}\n"
            f"Days left: {days_left}\n"
            f"Time:      {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}\n"
        )
        await _send_email(g.notify_email, subject, body)


async def _notify_subscribers(session, service_id: int, service_url: str,
                               new_status: str, prev_status: str):
    """Email confirmed status-page subscribers when a service goes DOWN or recovers."""
    if new_status not in ("DOWN", "UP"):
        return

    # Find status pages that include this service
    pages_result = await session.execute(select(StatusPageORM))
    pages = [p for p in pages_result.scalars().all() if service_id in (p.service_ids or [])]
    if not pages:
        return

    base_url = os.getenv("PUBLIC_BASE_URL", "").rstrip("/")
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    if new_status == "DOWN":
        subject_tpl = f"[Alert] {service_url} is DOWN"
        body_tpl = (
            f"Service outage detected\n\n"
            f"URL:     {service_url}\n"
            f"Status:  DOWN\n"
            f"Time:    {now_str}\n"
        )
    else:
        subject_tpl = f"[Resolved] {service_url} recovered"
        body_tpl = (
            f"Service recovered\n\n"
            f"URL:     {service_url}\n"
            f"Status:  UP (was {prev_status})\n"
            f"Time:    {now_str}\n"
        )

    loop = asyncio.get_event_loop()

    for page in pages:
        subs_result = await session.execute(
            select(StatusPageSubscriberORM).where(
                StatusPageSubscriberORM.slug == page.slug,
                StatusPageSubscriberORM.confirmed_at.isnot(None),
            )
        )
        for sub in subs_result.scalars().all():
            page_url = f"{base_url}/status/{page.slug}" if base_url else f"/status/{page.slug}"
            body = body_tpl + f"\nStatus page: {page_url}\n"
            await loop.run_in_executor(
                None,
                _send_notification_email_sync,
                sub.email, page.slug, subject_tpl, body, sub.unsubscribe_token, base_url,
            )


def _send_notification_email_sync(to: str, slug: str, subject: str, body: str,
                                   unsub_token: str, base_url: str) -> None:
    host = os.getenv("SMTP_HOST", "")
    if not host:
        return
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER", "")
    password = os.getenv("SMTP_PASS", "")
    from_addr = os.getenv("SMTP_FROM", user) or user

    unsub_url = (
        f"{base_url}/api/v1/public/status/{slug}/unsubscribe/{unsub_token}"
        if base_url else f"/api/v1/public/status/{slug}/unsubscribe/{unsub_token}"
    )
    full_body = f"{body}\n---\nUnsubscribe: {unsub_url}"

    from email.mime.text import MIMEText
    msg = MIMEText(full_body, "plain", "utf-8")
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = to

    try:
        with smtplib.SMTP(host, port, timeout=10) as server:
            server.ehlo()
            server.starttls()
            if user and password:
                server.login(user, password)
            server.sendmail(from_addr, [to], msg.as_string())
    except Exception:
        pass


# =========================================================
# SSL CHECK
# =========================================================
def _get_ssl_expiry_sync(url: str):
    try:
        hostname = urlparse(url).hostname
        if not hostname:
            return None
        ctx = ssl.create_default_context()
        with socket.create_connection((hostname, 443), timeout=5) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                cert = ssock.getpeercert()
                return datetime.strptime(
                    cert["notAfter"], "%b %d %H:%M:%S %Y %Z"
                ).replace(tzinfo=timezone.utc)
    except Exception:
        return None


async def _check_ssl(snap: ServiceSnapshot):
    if not snap.url.startswith("https://"):
        return None
    if snap.ssl_last_checked:
        last = snap.ssl_last_checked if snap.ssl_last_checked.tzinfo else \
               snap.ssl_last_checked.replace(tzinfo=timezone.utc)
        if (datetime.now(timezone.utc) - last).total_seconds() < SSL_CHECK_INTERVAL:
            return None
    loop = asyncio.get_event_loop()
    expiry = await loop.run_in_executor(None, _get_ssl_expiry_sync, snap.url)
    return {"expires_at": expiry, "checked_at": datetime.now(timezone.utc)}


# =========================================================
# DOMAIN EXPIRY CHECK
# =========================================================
def _get_domain_expiry_sync(url: str) -> Optional[datetime]:
    try:
        import whois as pythonwhois
        hostname = urlparse(url).hostname or ""
        # strip subdomains to get registrable domain
        parts = hostname.split(".")
        domain = ".".join(parts[-2:]) if len(parts) >= 2 else hostname
        w = pythonwhois.whois(domain)
        exp = w.expiration_date
        if isinstance(exp, list):
            exp = exp[0]
        if isinstance(exp, datetime):
            return exp.replace(tzinfo=timezone.utc) if not exp.tzinfo else exp
    except Exception:
        pass
    return None


async def _check_domain(snap: ServiceSnapshot):
    if snap.domain_last_checked:
        last = snap.domain_last_checked if snap.domain_last_checked.tzinfo else \
               snap.domain_last_checked.replace(tzinfo=timezone.utc)
        if (datetime.now(timezone.utc) - last).total_seconds() < DOMAIN_CHECK_INTERVAL:
            return None
    loop = asyncio.get_event_loop()
    expiry = await loop.run_in_executor(None, _get_domain_expiry_sync, snap.url)
    return {"expires_at": expiry, "checked_at": datetime.now(timezone.utc)}


# =========================================================
# STATUS RULE
# =========================================================
def calculate_status(success, latency, failure_count, snap: ServiceSnapshot,
                     http_error=False) -> str:
    if not success:
        if http_error:
            return "DOWN"
        if failure_count >= DOWN_FAILURE_THRESHOLD:
            return "DOWN"
        return "DEGRADED"
    if latency is None:
        return "DOWN"
    if latency <= snap.up_latency:
        return "UP"
    if latency <= snap.degraded_latency:
        return "DEGRADED"
    return "DOWN"


# =========================================================
# HTTP CHECK
# =========================================================
async def _http_check(snap: ServiceSnapshot) -> dict:
    method = (snap.method or "GET").upper()
    last_error = "Unknown"

    for _ in range(snap.max_retries):
        try:
            start = time.perf_counter()
            async with httpx.AsyncClient(timeout=snap.timeout, follow_redirects=True) as client:
                response = await client.request(
                    method, snap.url,
                    headers=snap.request_headers or {},
                    content=snap.request_body,
                )
            latency = round((time.perf_counter() - start) * 1000, 2)
            expected = snap.expected_status_codes or []
            ok = response.status_code in expected if expected else 200 <= response.status_code < 300
            if not ok:
                return {"success": False, "status_code": response.status_code,
                        "error": f"HTTP {response.status_code}", "latency": latency}
            if snap.keyword and snap.keyword not in response.text:
                return {"success": False, "error": f"Keyword not found", "latency": latency}
            return {"success": True, "latency": latency}
        except httpx.TimeoutException:
            last_error = "Request timed out"
        except httpx.ConnectError as e:
            last_error = f"Connection failed: {e}"
        except Exception as e:
            last_error = str(e)

    return {"success": False, "error": last_error, "latency": None}


# =========================================================
# TCP CHECK
# =========================================================
async def _tcp_check(snap: ServiceSnapshot) -> dict:
    host = urlparse(snap.url).hostname or snap.url
    port = snap.tcp_port or 80
    try:
        start = time.perf_counter()
        _, writer = await asyncio.wait_for(
            asyncio.open_connection(host, port), timeout=snap.timeout
        )
        latency = round((time.perf_counter() - start) * 1000, 2)
        writer.close()
        await writer.wait_closed()
        return {"success": True, "latency": latency}
    except asyncio.TimeoutError:
        return {"success": False, "error": "TCP timeout", "latency": None}
    except Exception as e:
        return {"success": False, "error": str(e), "latency": None}


# =========================================================
# ICMP PING CHECK
# =========================================================
async def _icmp_check(snap: ServiceSnapshot) -> dict:
    import platform, re, subprocess

    host = urlparse(snap.url).hostname or snap.url
    count = 3
    timeout = snap.timeout

    def _ping_sync() -> dict:
        system = platform.system()
        # -W on Linux = seconds; on macOS = milliseconds
        w_val = str(timeout * 1000) if system == "Darwin" else str(timeout)
        cmd = ["ping", "-c", str(count), "-W", w_val, host]

        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=timeout * count + 3,
            )
            output = result.stdout + result.stderr

            # Packet loss (e.g. "33% packet loss")
            loss_m = re.search(r"(\d+(?:\.\d+)?)\s*%\s+packet loss", output)
            packet_loss = float(loss_m.group(1)) if loss_m else (
                100.0 if result.returncode != 0 else 0.0
            )

            if packet_loss == 100.0:
                return {"success": False, "error": "100% packet loss", "latency": None}

            # Average RTT from stats line:
            # Linux:  "rtt min/avg/max/mdev = 0.4/0.5/0.6/0.1 ms"
            # macOS:  "round-trip min/avg/max/stddev = 0.4/0.5/0.6/0.1 ms"
            rtt_m = re.search(
                r"(?:rtt|round-trip)\s+min/avg/max/\w+\s*=\s*[\d.]+/([\d.]+)/[\d.]",
                output,
            )
            if rtt_m:
                avg_latency = round(float(rtt_m.group(1)), 2)
            else:
                # Fallback: first icmp_seq time= value
                single_m = re.search(r"time=([\d.]+)", output)
                avg_latency = round(float(single_m.group(1)), 2) if single_m else None

            return {"success": True, "latency": avg_latency}

        except subprocess.TimeoutExpired:
            return {"success": False, "error": "Ping timed out", "latency": None}
        except FileNotFoundError:
            return {"success": False, "error": "'ping' not found in PATH", "latency": None}
        except Exception as e:
            return {"success": False, "error": str(e), "latency": None}

    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, _ping_sync)


# =========================================================
# WEBSOCKET CHECK
# =========================================================
async def _websocket_check(snap: ServiceSnapshot) -> dict:
    try:
        import websockets
        start = time.perf_counter()
        async with websockets.connect(snap.url, open_timeout=snap.timeout) as ws:
            latency = round((time.perf_counter() - start) * 1000, 2)
            return {"success": True, "latency": latency}
    except ImportError:
        return {"success": False, "error": "websockets not installed", "latency": None}
    except Exception as e:
        return {"success": False, "error": str(e), "latency": None}


# =========================================================
# DNS CHECK
# =========================================================
async def _dns_check(snap: ServiceSnapshot) -> dict:
    import socket as _socket

    host = snap.url.strip()
    if "://" in host:
        host = urlparse(host).hostname or host

    record_type = (snap.dns_record_type or "A").upper()
    expected = (snap.dns_expected_ip or "").strip()
    family = _socket.AF_INET6 if record_type == "AAAA" else _socket.AF_INET

    def _resolve() -> dict:
        start = time.perf_counter()
        try:
            results = _socket.getaddrinfo(host, None, family)
            latency = round((time.perf_counter() - start) * 1000, 2)
            resolved = [r[4][0] for r in results]
            if expected and expected not in resolved:
                return {
                    "success": False,
                    "error": f"Expected {expected}, resolved {', '.join(resolved)}",
                    "latency": latency,
                }
            return {"success": True, "latency": latency}
        except _socket.gaierror as e:
            latency = round((time.perf_counter() - start) * 1000, 2)
            return {"success": False, "error": str(e), "latency": latency}
        except Exception as e:
            return {"success": False, "error": str(e), "latency": None}

    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, _resolve)


async def _do_check(snap: ServiceSnapshot) -> dict:
    mt = (snap.monitor_type or "HTTP").upper()
    if mt == "TCP":
        return await _tcp_check(snap)
    if mt == "ICMP":
        return await _icmp_check(snap)
    if mt == "WEBSOCKET":
        return await _websocket_check(snap)
    if mt == "DNS":
        return await _dns_check(snap)
    return await _http_check(snap)


# =========================================================
# HEARTBEAT TIMEOUT CHECK
# =========================================================
async def _check_heartbeat_timeouts(snapshots: list, now: datetime) -> None:
    heartbeat_snaps = [s for s in snapshots if s.monitor_type.upper() == "HEARTBEAT" and not s.paused]
    if not heartbeat_snaps:
        return
    async with AsyncSessionLocal() as session:
        async with session.begin():
            for snap in heartbeat_snaps:
                service = await session.get(ServiceORM, snap.id)
                if service is None:
                    continue
                # Grace: if never pinged, give the full check_interval from first creation
                last = snap.last_ping
                if last is None:
                    # No ping yet — stay UP until interval expires from last_check (creation time)
                    if snap.last_check is not None:
                        ref = snap.last_check if snap.last_check.tzinfo else snap.last_check.replace(tzinfo=timezone.utc)
                        if (now - ref).total_seconds() > snap.check_interval:
                            if service.status != "DOWN":
                                service.status = "DOWN"
                                service.last_check = now
                                session.add(EventORM(service_id=snap.id, type="DOWN", created_at=now))
                    continue
                last_utc = last if last.tzinfo else last.replace(tzinfo=timezone.utc)
                elapsed = (now - last_utc).total_seconds()
                prev = service.status
                if elapsed > snap.check_interval:
                    if prev != "DOWN":
                        service.status = "DOWN"
                        service.last_check = now
                        session.add(EventORM(service_id=snap.id, type="DOWN", created_at=now))
                else:
                    if prev in ("DOWN", "DEGRADED"):
                        service.status = "UP"
                        service.last_check = now
                        session.add(EventORM(service_id=snap.id, type="UP", created_at=now))


# =========================================================
# SCREENSHOT CAPTURE
# =========================================================
async def _capture_screenshot(service_id: int, url: str) -> None:
    """Background task: take a Playwright screenshot and update last_screenshot_at."""
    try:
        from uptime_api.utils.screenshot import take_screenshot
        path = await take_screenshot(url, service_id)
        if path:
            async with AsyncSessionLocal() as session:
                service = await session.get(ServiceORM, service_id)
                if service:
                    service.last_screenshot_at = datetime.now(timezone.utc)
                    await session.commit()
    except Exception as exc:
        print(f"[screenshot] Background task error for service {service_id}: {exc}")


# =========================================================
# MAIN MONITOR TICK
# =========================================================
async def _tick():
    now = datetime.now(BR_TZ)
    now_utc = datetime.now(timezone.utc)

    async with AsyncSessionLocal() as session:
        svc_result = await session.execute(select(ServiceORM))
        orm_services = svc_result.scalars().all()

        stg_result = await session.execute(select(SettingsORM).where(SettingsORM.id == 1))
        settings_orm = stg_result.scalar_one_or_none()
        if not settings_orm:
            return

        maint_result = await session.execute(select(MaintenanceWindowORM))
        maintenance_windows = maint_result.scalars().all()

        rules_result = await session.execute(
            select(AlertRuleORM).where(AlertRuleORM.enabled == True)  # noqa: E712
        )
        alert_rules = [
            {
                "service_id": r.service_id,
                "min_consecutive_failures": r.min_consecutive_failures,
                "min_recovery_checks": r.min_recovery_checks,
                "notify_down": r.notify_down,
                "notify_degraded": r.notify_degraded,
                "notify_recovery": r.notify_recovery,
            }
            for r in rules_result.scalars().all()
        ]

        silences_result = await session.execute(select(AlertSilenceORM))
        alert_silences = [
            {
                "service_id": s.service_id,
                "starts_at": s.starts_at,
                "ends_at": s.ends_at,
            }
            for s in silences_result.scalars().all()
        ]

        policies_result = await session.execute(
            select(EscalationPolicyORM).where(EscalationPolicyORM.enabled == True)  # noqa: E712
        )
        escalation_policies = policies_result.scalars().all()

        g = SettingsSnapshot(
            check_interval=settings_orm.check_interval,
            timeout=settings_orm.timeout,
            max_retries=settings_orm.max_retries,
            up_latency=settings_orm.up_latency,
            degraded_latency=settings_orm.degraded_latency,
            webhook_url=settings_orm.webhook_url or "",
            notify_down=settings_orm.notify_down,
            notify_degraded=settings_orm.notify_degraded,
            notify_recovery=settings_orm.notify_recovery,
            slack_webhook_url=settings_orm.slack_webhook_url or "",
            discord_webhook_url=settings_orm.discord_webhook_url or "",
            teams_webhook_url=settings_orm.teams_webhook_url or "",
            telegram_bot_token=settings_orm.telegram_bot_token or "",
            telegram_chat_id=settings_orm.telegram_chat_id or "",
            pagerduty_key=settings_orm.pagerduty_key or "",
            opsgenie_key=settings_orm.opsgenie_key or "",
            webhook_template=settings_orm.webhook_template or "",
            enable_anomaly_detection=bool(settings_orm.enable_anomaly_detection),
            global_blackout=bool(settings_orm.global_blackout),
            notify_email=settings_orm.notify_email or "",
            weekly_report_enabled=bool(settings_orm.weekly_report_enabled),
            screenshot_on_failure=bool(settings_orm.screenshot_on_failure),
        )

        snapshots = [
            ServiceSnapshot(
                id=s.id, url=s.url, status=s.status,
                failure_count=s.failure_count or 0, paused=s.paused,
                monitor_type=s.monitor_type or "HTTP",
                tcp_port=s.tcp_port,
                method=s.method or "GET",
                expected_status_codes=s.expected_status_codes or [],
                keyword=s.keyword,
                request_headers=s.request_headers or {},
                request_body=s.request_body,
                timeout=_eff(s.timeout, g.timeout),
                max_retries=_eff(s.max_retries, g.max_retries),
                up_latency=_eff(s.up_latency, g.up_latency),
                degraded_latency=_eff(s.degraded_latency, g.degraded_latency),
                check_interval=_eff(s.check_interval, g.check_interval),
                last_check=s.last_check,
                ssl_last_checked=s.ssl_last_checked,
                domain_last_checked=s.domain_last_checked,
                slack_webhook_url=s.slack_webhook_url,
                discord_webhook_url=s.discord_webhook_url,
                teams_webhook_url=s.teams_webhook_url,
                dns_record_type=s.dns_record_type or "A",
                dns_expected_ip=s.dns_expected_ip,
                ssl_alert_threshold=s.ssl_alert_threshold if s.ssl_alert_threshold is not None else 30,
                last_ping=s.last_ping,
                min_locations_down=s.min_locations_down if s.min_locations_down is not None else 1,
            )
            for s in orm_services
        ]

        maintenance_snap = [
            type("MW", (), {"service_id": w.service_id,
                            "start_at": w.start_at, "end_at": w.end_at})()
            for w in maintenance_windows
        ]

    # Heartbeat services: check timeout, don't do HTTP/TCP polling
    await _check_heartbeat_timeouts(snapshots, now_utc)

    due = [s for s in snapshots if not s.paused
           and s.monitor_type.upper() != "HEARTBEAT"
           and (_due_for_check(s, now) or s.status == "MAINTENANCE")]
    if not due:
        return

    check_results = await asyncio.gather(*[_do_check(s) for s in due], return_exceptions=True)
    ssl_results = await asyncio.gather(*[_check_ssl(s) for s in due], return_exceptions=True)
    domain_results = await asyncio.gather(*[_check_domain(s) for s in due], return_exceptions=True)

    async with AsyncSessionLocal() as session:
        # Pre-compute latency medians for anomaly detection
        latency_medians: dict[int, float] = {}
        if g.enable_anomaly_detection:
            from collections import defaultdict
            due_ids = [s.id for s in due]
            rows = (await session.execute(
                select(CheckORM.service_id, CheckORM.latency)
                .where(CheckORM.service_id.in_(due_ids))
                .where(CheckORM.latency.isnot(None))
                .order_by(CheckORM.service_id, CheckORM.timestamp.desc())
            )).all()
            latency_map: dict[int, list[float]] = defaultdict(list)
            for svc_id, lat in rows:
                if len(latency_map[svc_id]) < 100:
                    latency_map[svc_id].append(lat)
            for svc_id, vals in latency_map.items():
                vals_sorted = sorted(vals)
                mid = len(vals_sorted) // 2
                latency_medians[svc_id] = (vals_sorted[mid] + vals_sorted[~mid]) / 2

        async with session.begin():
            for snap, check_result, ssl_result, domain_result in zip(
                due, check_results, ssl_results, domain_results
            ):
                if isinstance(check_result, Exception):
                    continue

                service = await session.get(ServiceORM, snap.id)
                if service is None:
                    continue

                in_maint = _is_in_maintenance(maintenance_snap, snap.id, now)
                if in_maint:
                    if service.status != "MAINTENANCE":
                        service.status = "MAINTENANCE"
                        session.add(EventORM(service_id=snap.id, type="MAINTENANCE",
                                             created_at=datetime.now(timezone.utc)))
                    continue

                prev_status = service.status

                if check_result["success"]:
                    service.failure_count = 0
                    service.latency = check_result["latency"]
                    service.last_check = now
                    new_status = calculate_status(True, check_result["latency"], 0, snap)
                else:
                    service.failure_count = (service.failure_count or 0) + 1
                    service.consecutive_up_count = 0
                    service.latency = check_result.get("latency")
                    service.last_check = now
                    new_status = calculate_status(
                        False, service.latency, service.failure_count,
                        snap, "status_code" in check_result
                    )

                # Anomaly detection: latency > 3× median of last 100 checks → DEGRADED
                if (
                    new_status == "UP"
                    and g.enable_anomaly_detection
                    and service.latency is not None
                    and snap.id in latency_medians
                    and latency_medians[snap.id] > 0
                    and service.latency > 3 * latency_medians[snap.id]
                ):
                    new_status = "DEGRADED"

                # Multi-location aggregation: DOWN only if N-of-M locations agree
                if snap.min_locations_down > 1:
                    window_start = now_utc - timedelta(
                        seconds=max(snap.check_interval * 3, 60)
                    )
                    loc_rows = (await session.execute(
                        select(CheckORM.location, CheckORM.status, CheckORM.timestamp)
                        .where(
                            CheckORM.service_id == snap.id,
                            CheckORM.location.isnot(None),
                            CheckORM.timestamp >= window_start,
                        )
                        .order_by(CheckORM.location, CheckORM.timestamp.desc())
                    )).all()
                    # Latest result per location
                    seen: set = set()
                    loc_statuses: list[str] = []
                    for row in loc_rows:
                        if row.location not in seen:
                            seen.add(row.location)
                            loc_statuses.append(row.status)
                    all_statuses = [new_status] + loc_statuses
                    down_count = sum(1 for s in all_statuses if s == "DOWN")
                    degraded_count = sum(1 for s in all_statuses if s == "DEGRADED")
                    if down_count >= snap.min_locations_down:
                        new_status = "DOWN"
                    elif degraded_count > 0:
                        new_status = "DEGRADED"
                    else:
                        new_status = "UP"

                service.status = new_status

                if ssl_result and not isinstance(ssl_result, Exception):
                    service.ssl_expires_at = ssl_result["expires_at"]
                    service.ssl_last_checked = ssl_result["checked_at"]

                if domain_result and not isinstance(domain_result, Exception):
                    service.domain_expires_at = domain_result["expires_at"]
                    service.domain_last_checked = domain_result["checked_at"]

                # SSL expiry alert
                ssl_exp = service.ssl_expires_at
                if ssl_exp and snap.url.startswith("https://"):
                    exp_utc = ssl_exp if ssl_exp.tzinfo else ssl_exp.replace(tzinfo=timezone.utc)
                    days_left = (exp_utc - now_utc).days
                    if days_left <= snap.ssl_alert_threshold:
                        existing_ssl_q = await session.execute(
                            select(AlertORM).where(
                                AlertORM.service_id == snap.id,
                                AlertORM.type == "SSL_EXPIRY",
                                AlertORM.status.in_(["ACTIVE", "ACKNOWLEDGED"]),
                            ).limit(1)
                        )
                        if existing_ssl_q.scalar_one_or_none() is None:
                            session.add(AlertORM(
                                service_id=snap.id,
                                type="SSL_EXPIRY",
                                status="ACTIVE",
                                created_at=now_utc,
                            ))
                            if not _is_silenced(alert_silences, snap.id, now) and not g.global_blackout:
                                await _notify_ssl_expiry(snap, g, days_left)
                    else:
                        # Cert renewed — resolve open SSL_EXPIRY alerts
                        ssl_alerts_q = await session.execute(
                            select(AlertORM).where(
                                AlertORM.service_id == snap.id,
                                AlertORM.type == "SSL_EXPIRY",
                                AlertORM.status.in_(["ACTIVE", "ACKNOWLEDGED"]),
                            )
                        )
                        for alert in ssl_alerts_q.scalars():
                            alert.status = "RESOLVED"
                            alert.resolved_at = now_utc

                session.add(CheckORM(service_id=snap.id, status=new_status,
                                     latency=service.latency, timestamp=now))

                if prev_status != new_status:
                    session.add(EventORM(service_id=snap.id, type=new_status,
                                         created_at=now_utc))

                rule = _get_alert_rule(alert_rules, snap.id)
                threshold = rule["min_consecutive_failures"] if rule else 1
                silenced = _is_silenced(alert_silences, snap.id, now) or g.global_blackout

                # Screenshot on new DOWN transition (HTTP/WEBSOCKET services only)
                if (
                    new_status == "DOWN"
                    and prev_status != "DOWN"
                    and g.screenshot_on_failure
                    and snap.monitor_type.upper() in ("HTTP", "WEBSOCKET")
                    and snap.url
                ):
                    asyncio.create_task(_capture_screenshot(snap.id, snap.url))

                if new_status in ("DOWN", "DEGRADED") and service.failure_count >= threshold:
                    if not g.global_blackout:
                        existing = await session.execute(
                            select(AlertORM).where(
                                AlertORM.service_id == snap.id,
                                AlertORM.status.in_(["ACTIVE", "ACKNOWLEDGED"]),
                            ).limit(1)
                        )
                        if existing.scalar_one_or_none() is None:
                            _esc_policy = _find_escalation_policy(escalation_policies, snap.id)
                            _esc_step0_delay = (
                                sorted(_esc_policy.steps, key=lambda s: s["step_order"])[0]["delay_minutes"]
                                if _esc_policy and _esc_policy.steps else None
                            )
                            session.add(AlertORM(
                                service_id=snap.id,
                                type=new_status,
                                status="ACTIVE",
                                created_at=now_utc,
                                escalation_policy_id=_esc_policy.id if _esc_policy else None,
                                escalation_step=0,
                                next_escalation_at=(
                                    now_utc + timedelta(minutes=_esc_step0_delay)
                                    if _esc_step0_delay is not None else None
                                ),
                            ))
                            if not silenced:
                                should_notify = True
                                if rule:
                                    if new_status == "DOWN" and not rule["notify_down"]:
                                        should_notify = False
                                    elif new_status == "DEGRADED" and not rule["notify_degraded"]:
                                        should_notify = False
                                if should_notify:
                                    await _notify(snap, g, prev_status, new_status)
                                await _notify_subscribers(
                                    session, snap.id, snap.url, new_status, prev_status
                                )

                elif new_status == "UP":
                    service.consecutive_up_count = (service.consecutive_up_count or 0) + 1
                    min_recovery = rule["min_recovery_checks"] if rule else 1

                    if prev_status in ("DOWN", "DEGRADED"):
                        # Resolve open alerts immediately regardless of threshold
                        active_q = await session.execute(
                            select(AlertORM).where(
                                AlertORM.service_id == snap.id,
                                AlertORM.status.in_(["ACTIVE", "ACKNOWLEDGED"]),
                            )
                        )
                        for alert in active_q.scalars():
                            alert.status = "RESOLVED"
                            alert.resolved_at = now_utc

                        # Notify only if threshold already met on this first UP tick
                        if service.consecutive_up_count >= min_recovery:
                            if not silenced:
                                if rule is None or rule["notify_recovery"]:
                                    await _notify(snap, g, prev_status, new_status)
                            await _notify_subscribers(
                                session, snap.id, snap.url, new_status, prev_status
                            )
                        # else: notification is deferred until threshold is met

                    elif prev_status == "UP" and min_recovery > 1 and service.consecutive_up_count == min_recovery:
                        # Deferred recovery notification: we just crossed the threshold.
                        # Check for a recently-resolved alert to confirm this is a real recovery.
                        recent_window = now_utc - timedelta(
                            seconds=snap.check_interval * (min_recovery + 2)
                        )
                        recent_q = await session.execute(
                            select(AlertORM).where(
                                AlertORM.service_id == snap.id,
                                AlertORM.status == "RESOLVED",
                                AlertORM.resolved_at >= recent_window,
                            ).limit(1)
                        )
                        if recent_q.scalar_one_or_none() is not None:
                            if not silenced:
                                if rule is None or rule["notify_recovery"]:
                                    await _notify(snap, g, "DOWN", "UP")
                            await _notify_subscribers(
                                session, snap.id, snap.url, "UP", "DOWN"
                            )


async def _purge_old_checks():
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(SettingsORM).where(SettingsORM.id == 1))
        settings_orm = result.scalar_one_or_none()
        if not settings_orm:
            return
        retention = settings_orm.check_retention_days
        if retention <= 0:
            return
        cutoff = datetime.now(timezone.utc) - timedelta(days=retention)
        await session.execute(delete(CheckORM).where(CheckORM.created_at < cutoff))
        await session.commit()


async def _advance_recurring_windows() -> None:
    """For each just-expired recurring maintenance window, spawn the next occurrence."""
    now = datetime.now(timezone.utc)
    lookback = now - timedelta(minutes=10)
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(MaintenanceWindowORM).where(
                MaintenanceWindowORM.recurrence_rule.isnot(None),
                MaintenanceWindowORM.end_at <= now,
                MaintenanceWindowORM.end_at >= lookback,
            )
        )
        expired = result.scalars().all()
        for w in expired:
            try:
                rule_str = w.recurrence_rule
                start = w.start_at if w.start_at.tzinfo else w.start_at.replace(tzinfo=timezone.utc)
                end   = w.end_at   if w.end_at.tzinfo   else w.end_at.replace(tzinfo=timezone.utc)
                duration = end - start
                rule = rrulestr(rule_str, dtstart=start.replace(tzinfo=None))
                next_start_naive = rule.after(start.replace(tzinfo=None))
                if next_start_naive is None:
                    continue
                next_start = next_start_naive.replace(tzinfo=timezone.utc)
                # Mark expired window as processed so we don't re-spawn it
                w.recurrence_rule = None
                session.add(MaintenanceWindowORM(
                    service_id=w.service_id,
                    title=w.title,
                    start_at=next_start,
                    end_at=next_start + duration,
                    reason=w.reason,
                    created_at=now,
                    recurrence_rule=rule_str,
                ))
            except Exception as e:
                print(f"[monitor] recurrence advance error for window {w.id}: {e}")
        await session.commit()


async def _fire_escalation_step(step: dict, alert: AlertORM, service: ServiceORM, settings: SettingsORM):
    channel = step.get("channel", "")
    target = step.get("target", "").strip()
    emoji = "🔴" if alert.type == "DOWN" else "🟠"
    msg = (
        f"{emoji} *Escalation — {alert.type}*\n"
        f"Service: `{service.url}`\n"
        f"Step {step.get('step_order', '?')} escalation triggered\n"
        f"Time: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}"
    )
    color = "#EF4444" if alert.type == "DOWN" else "#F97316"

    if channel == "slack":
        url = target or settings.slack_webhook_url or ""
        if url:
            await _send_webhook(url, {
                "text": f"{emoji} *Escalation alert: {service.url} is {alert.type}*",
                "attachments": [{"color": color, "text": f"Step {step.get('step_order')} escalation"}],
            })

    elif channel == "discord":
        url = target or settings.discord_webhook_url or ""
        if url:
            await _send_webhook(url, {
                "embeds": [{
                    "title": f"{emoji} Escalation: service is {alert.type}",
                    "description": f"**{service.url}** — step {step.get('step_order')} escalation",
                    "color": int(color.lstrip("#"), 16),
                }]
            })

    elif channel == "teams":
        url = target or settings.teams_webhook_url or ""
        if url:
            await _send_webhook(url, {
                "@type": "MessageCard",
                "@context": "https://schema.org/extensions",
                "summary": f"Escalation: {service.url} is {alert.type}",
                "themeColor": color.lstrip("#"),
                "sections": [{
                    "activityTitle": f"{emoji} Escalation — {alert.type}",
                    "activitySubtitle": service.url,
                    "facts": [
                        {"name": "Step", "value": str(step.get("step_order", "?"))},
                        {"name": "Time", "value": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")},
                    ],
                }],
            })

    elif channel == "telegram":
        tok = settings.telegram_bot_token or ""
        chat = target or settings.telegram_chat_id or ""
        if tok and chat:
            await _send_telegram(tok, chat, msg)

    elif channel == "email":
        addr = target or settings.notify_email or ""
        if addr:
            subject = f"[Uptime] Escalation: {service.url} is {alert.type}"
            body = (
                f"Escalation Alert\n\n"
                f"URL:  {service.url}\n"
                f"Status: {alert.type}\n"
                f"Step: {step.get('step_order', '?')}\n"
                f"Time: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}\n"
            )
            await _send_email(addr, subject, body)

    elif channel == "webhook":
        if target:
            await _send_webhook(target, {
                "service_url": service.url,
                "status": alert.type,
                "escalation_step": step.get("step_order"),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })


async def _run_escalation_check():
    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as session:
        q = await session.execute(
            select(AlertORM).where(
                AlertORM.status == "ACTIVE",
                AlertORM.escalation_policy_id.isnot(None),
                AlertORM.next_escalation_at.isnot(None),
                AlertORM.next_escalation_at <= now,
            )
        )
        due_alerts = q.scalars().all()
        if not due_alerts:
            return

        settings_q = await session.execute(select(SettingsORM).where(SettingsORM.id == 1))
        settings_orm = settings_q.scalar_one_or_none()
        if not settings_orm:
            return

        for alert in due_alerts:
            policy_q = await session.execute(
                select(EscalationPolicyORM).where(EscalationPolicyORM.id == alert.escalation_policy_id)
            )
            policy = policy_q.scalar_one_or_none()
            if not policy or not policy.steps:
                alert.next_escalation_at = None
                continue

            sorted_steps = sorted(policy.steps, key=lambda s: s["step_order"])
            step_idx = alert.escalation_step
            if step_idx >= len(sorted_steps):
                alert.next_escalation_at = None
                continue

            step = sorted_steps[step_idx]
            service = await session.get(ServiceORM, alert.service_id)
            if service is None:
                alert.next_escalation_at = None
                continue

            try:
                await _fire_escalation_step(step, alert, service, settings_orm)
            except Exception as e:
                print(f"[escalation] step fire error: {e}")

            alert.escalation_step = step_idx + 1
            if step_idx + 1 < len(sorted_steps):
                next_step = sorted_steps[step_idx + 1]
                alert.next_escalation_at = now + timedelta(minutes=next_step["delay_minutes"])
            else:
                alert.next_escalation_at = None

        await session.commit()


# =========================================================
# WEEKLY REPORT
# =========================================================
def _weekly_report_html(
    report_date: str,
    services: list,
    check_stats: dict,
    incident_counts: dict,
) -> str:
    rows = []
    for s in services:
        if s.paused:
            continue
        stats = check_stats.get(s.id)
        if stats:
            total, down_c, degraded_c = stats
            uptime = round(((total - down_c - degraded_c) / total) * 100, 2) if total else 100.0
        else:
            uptime = 100.0

        sla = s.sla_target or 0.0
        violation = sla > 0 and uptime < sla
        incidents = incident_counts.get(s.id, 0)

        color = "#16a34a" if uptime >= 99 else ("#d97706" if uptime >= 95 else "#dc2626")
        flag = " ⚠" if violation else ""
        rows.append(
            f"<tr>"
            f'<td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;">{s.name}{flag}</td>'
            f'<td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;color:{color};font-weight:600;">{uptime:.2f}%</td>'
            f'<td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;">{sla:.1f}%</td>'
            f'<td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;">{incidents}</td>'
            f"</tr>"
        )

    table = (
        '<table style="border-collapse:collapse;width:100%;font-family:sans-serif;font-size:14px;">'
        '<thead><tr style="background:#f3f4f6;">'
        '<th style="padding:8px 10px;text-align:left;">Service</th>'
        '<th style="padding:8px 10px;text-align:left;">Uptime (7d)</th>'
        '<th style="padding:8px 10px;text-align:left;">SLA Target</th>'
        '<th style="padding:8px 10px;text-align:left;">Incidents</th>'
        "</tr></thead>"
        f"<tbody>{''.join(rows)}</tbody>"
        "</table>"
    ) if rows else "<p>No active services to report.</p>"

    violations = [
        s.name for s in services
        if not s.paused and s.sla_target and s.sla_target > 0
        and check_stats.get(s.id) is not None
        and (lambda st: round(((st[0] - st[1] - st[2]) / st[0]) * 100, 2) if st[0] else 100.0)(check_stats[s.id]) < s.sla_target
    ]
    violation_block = (
        '<p style="color:#dc2626;font-weight:600;">SLA violations: '
        + ", ".join(violations)
        + "</p>"
        if violations else '<p style="color:#16a34a;">No SLA violations this week.</p>'
    )

    return f"""<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;max-width:700px;margin:0 auto;padding:20px;color:#111827;">
  <h2 style="margin-bottom:4px;">Weekly Uptime Report</h2>
  <p style="color:#6b7280;margin-top:0;">Period ending {report_date} — last 7 days</p>
  {violation_block}
  {table}
  <p style="color:#9ca3af;font-size:12px;margin-top:20px;">
    Generated automatically by Uptime Monitor.
  </p>
</body>
</html>"""


def _send_weekly_report_sync(to: str, html: str, subject: str) -> None:
    host = os.getenv("SMTP_HOST", "")
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER", "")
    password = os.getenv("SMTP_PASS", "")
    from_addr = os.getenv("SMTP_FROM", user) or user

    if not host or not to:
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = to
    msg.attach(MIMEText(html, "html", "utf-8"))

    with smtplib.SMTP(host, port, timeout=10) as server:
        server.ehlo()
        server.starttls()
        if user and password:
            server.login(user, password)
        server.sendmail(from_addr, [to], msg.as_string())


async def _send_weekly_report() -> None:
    from sqlalchemy import case as sa_case, func

    async with AsyncSessionLocal() as session:
        settings_q = await session.execute(select(SettingsORM).where(SettingsORM.id == 1))
        settings_orm = settings_q.scalar_one_or_none()
        if not settings_orm:
            return
        if not settings_orm.weekly_report_enabled:
            return
        to_addr = settings_orm.notify_email or ""
        if not to_addr:
            print("[weekly-report] weekly_report_enabled but notify_email is empty — skipping")
            return

        since = datetime.now(timezone.utc) - timedelta(days=7)

        services_q = await session.execute(select(ServiceORM))
        services = services_q.scalars().all()

        agg_q = await session.execute(
            select(
                CheckORM.service_id,
                func.count().label("total"),
                func.count(sa_case((CheckORM.status == "DOWN", 1))).label("down_c"),
                func.count(sa_case((CheckORM.status == "DEGRADED", 1))).label("degraded_c"),
            )
            .where(CheckORM.timestamp >= since)
            .group_by(CheckORM.service_id)
        )
        check_stats: dict = {row.service_id: (row.total, row.down_c, row.degraded_c) for row in agg_q}

        inc_q = await session.execute(
            select(
                IncidentORM.service_id,
                func.count().label("cnt"),
            )
            .where(IncidentORM.created_at >= since)
            .group_by(IncidentORM.service_id)
        )
        incident_counts: dict = {row.service_id: row.cnt for row in inc_q}

    report_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    subject = f"Weekly Uptime Report — {report_date}"
    html = _weekly_report_html(report_date, services, check_stats, incident_counts)

    try:
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, _send_weekly_report_sync, to_addr, html, subject)
        print(f"[weekly-report] Sent to {to_addr}")
    except Exception as exc:
        print(f"[weekly-report] Send error: {exc}")


async def monitor_loop():
    last_purge: Optional[datetime] = None
    last_recurrence: Optional[datetime] = None
    last_weekly_report: Optional[datetime] = None
    while True:
        try:
            await _tick()
        except Exception as e:
            print(f"[monitor] Error: {e}")

        try:
            await _run_escalation_check()
        except Exception as e:
            print(f"[monitor] Escalation error: {e}")

        now = datetime.now(timezone.utc)
        # Advance recurring maintenance windows every 5 minutes
        if last_recurrence is None or (now - last_recurrence).total_seconds() >= 300:
            try:
                await _advance_recurring_windows()
            except Exception as e:
                print(f"[monitor] Recurrence error: {e}")
            last_recurrence = now

        if last_purge is None or (now - last_purge).total_seconds() >= 86400:
            try:
                await _purge_old_checks()
            except Exception as e:
                print(f"[monitor] Purge error: {e}")
            last_purge = now

        # Weekly report: send on Mondays, no more than once every 6 days
        is_monday = now.weekday() == 0
        six_days = 6 * 86400
        report_due = last_weekly_report is None or (now - last_weekly_report).total_seconds() >= six_days
        if is_monday and report_due:
            try:
                await _send_weekly_report()
            except Exception as e:
                print(f"[monitor] Weekly report error: {e}")
            last_weekly_report = now

        await asyncio.sleep(1)

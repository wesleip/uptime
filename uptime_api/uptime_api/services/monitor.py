import asyncio
import httpx
import ssl
import socket
import time
from datetime import datetime, timezone, timedelta
from urllib.parse import urlparse

from uptime_api.db import db
from uptime_api.models.check import CheckRecord
from uptime_api.services.event_service import create_event

BR_TZ = timezone(timedelta(hours=-3))

DOWN_FAILURE_THRESHOLD = 3
SSL_CHECK_INTERVAL = 3600  # re-check SSL every hour


# =========================================================
# HELPERS
# =========================================================
def _eff(service_val, global_val):
    return service_val if service_val is not None else global_val


def _settings(service):
    g = db.settings
    return {
        "timeout": _eff(service.timeout, g.timeout),
        "max_retries": _eff(service.max_retries, g.max_retries),
        "up_latency": _eff(service.up_latency, g.up_latency),
        "degraded_latency": _eff(service.degraded_latency, g.degraded_latency),
        "check_interval": _eff(service.check_interval, g.check_interval),
    }


# =========================================================
# MAINTENANCE
# =========================================================
def _is_in_maintenance(service_id: int, now: datetime) -> bool:
    now_utc = now.astimezone(timezone.utc)
    for w in db.maintenance_windows:
        if w.service_id != service_id:
            continue
        start = w.start_at if w.start_at.tzinfo else w.start_at.replace(tzinfo=timezone.utc)
        end = w.end_at if w.end_at.tzinfo else w.end_at.replace(tzinfo=timezone.utc)
        if start <= now_utc <= end:
            return True
    return False


# =========================================================
# SSL CERTIFICATE CHECK
# =========================================================
def _get_ssl_expiry_sync(url: str):
    """Blocking — run in executor."""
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


async def _update_ssl(service):
    if not service.url.startswith("https://"):
        return
    now = datetime.now(timezone.utc)
    if service.ssl_last_checked:
        elapsed = (now - service.ssl_last_checked.replace(tzinfo=timezone.utc)
                   if service.ssl_last_checked.tzinfo is None
                   else now - service.ssl_last_checked).total_seconds()
        if elapsed < SSL_CHECK_INTERVAL:
            return
    loop = asyncio.get_event_loop()
    expiry = await loop.run_in_executor(None, _get_ssl_expiry_sync, service.url)
    service.ssl_expires_at = expiry
    service.ssl_last_checked = now


# =========================================================
# HTTP REQUEST WITH RETRY
# =========================================================
async def request_with_retry(url: str, service):
    """
    Retry logic:
      - Network errors: retry up to max_retries
      - HTTP errors / keyword mismatch: definitive — no retry
      - Redirects: followed transparently
    """
    cfg = _settings(service)
    method = (service.method or "GET").upper()
    headers = service.request_headers or {}
    body = service.request_body or None
    expected_codes = service.expected_status_codes or []
    keyword = service.keyword
    last_error = "Unknown error"

    for attempt in range(cfg["max_retries"]):
        try:
            start = time.perf_counter()
            async with httpx.AsyncClient(
                timeout=cfg["timeout"],
                follow_redirects=True,
            ) as client:
                response = await client.request(
                    method, url,
                    headers=headers,
                    content=body,
                )
            latency = round((time.perf_counter() - start) * 1000, 2)

            # Status code validation
            if expected_codes:
                ok = response.status_code in expected_codes
            else:
                ok = 200 <= response.status_code < 300

            if not ok:
                return {
                    "success": False,
                    "status_code": response.status_code,
                    "error": f"HTTP {response.status_code}",
                    "latency": latency,
                }

            # Keyword validation
            if keyword and keyword not in response.text:
                return {
                    "success": False,
                    "status_code": response.status_code,
                    "error": f"Keyword '{keyword}' not found in response",
                    "latency": latency,
                }

            return {
                "success": True,
                "status_code": response.status_code,
                "latency": latency,
            }

        except httpx.TimeoutException:
            last_error = "Request timed out"
        except httpx.TooManyRedirects:
            return {"success": False, "error": "Too many redirects", "latency": None}
        except httpx.ConnectError as e:
            last_error = f"Connection failed: {e}"
        except Exception as e:
            last_error = str(e)

    return {"success": False, "error": last_error, "latency": None}


# =========================================================
# STATUS RULE
# =========================================================
def calculate_status(
    success: bool,
    latency: float | None,
    failure_count: int,
    service,
    http_error: bool = False,
) -> str:
    cfg = _settings(service)

    if not success:
        if http_error:
            return "DOWN"
        if failure_count >= DOWN_FAILURE_THRESHOLD:
            return "DOWN"
        return "DEGRADED"

    if latency is None:
        return "DOWN"

    if latency <= cfg["up_latency"]:
        return "UP"

    if latency <= cfg["degraded_latency"]:
        return "DEGRADED"

    return "DOWN"


# =========================================================
# CHECK SERVICE
# =========================================================
async def check_service(service):
    now = datetime.now(BR_TZ)

    if service.paused:
        service.status = "PAUSED"
        return

    # Maintenance window
    if _is_in_maintenance(service.id, now):
        if service.status != "MAINTENANCE":
            service.status = "MAINTENANCE"
            create_event(service.id, "MAINTENANCE")
        return

    # If coming out of maintenance, force a fresh check (status will be updated below)

    # SSL check (throttled)
    asyncio.create_task(_update_ssl(service))

    result = await request_with_retry(service.url, service)
    previous_status = service.status
    http_error = not result["success"] and "status_code" in result

    if not result["success"]:
        service.failure_count += 1
        service.latency = result.get("latency")
        service.last_check = now

        new_status = calculate_status(
            success=False,
            latency=service.latency,
            failure_count=service.failure_count,
            service=service,
            http_error=http_error,
        )
    else:
        service.failure_count = 0
        service.latency = result["latency"]
        service.last_check = now

        new_status = calculate_status(
            success=True,
            latency=result["latency"],
            failure_count=0,
            service=service,
        )

    service.status = new_status

    if previous_status != new_status:
        create_event(service.id, new_status)

    db.checks.append(
        CheckRecord(
            service_id=service.id,
            status=new_status,
            latency=service.latency,
            timestamp=now,
        )
    )


# =========================================================
# MONITOR LOOP — per-service interval scheduling
# =========================================================
def _due_for_check(service, now: datetime) -> bool:
    if service.paused:
        return False
    interval = _eff(service.check_interval, db.settings.check_interval)
    if service.last_check is None:
        return True
    elapsed = (now - service.last_check).total_seconds()
    return elapsed >= interval


async def monitor_loop():
    while True:
        now = datetime.now(BR_TZ)
        tasks = [
            check_service(service)
            for service in db.services
            if _due_for_check(service, now) or service.status == "MAINTENANCE"
        ]
        if tasks:
            await asyncio.gather(*tasks)
        await asyncio.sleep(1)

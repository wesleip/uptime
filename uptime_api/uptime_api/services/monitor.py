import asyncio
import socket
import ssl
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import urlparse

import httpx
from sqlalchemy import select

from uptime_api.database.engine import AsyncSessionLocal
from uptime_api.database.models import (
    CheckORM,
    EventORM,
    MaintenanceWindowORM,
    ServiceORM,
    SettingsORM,
)

BR_TZ = timezone(timedelta(hours=-3))

DOWN_FAILURE_THRESHOLD = 3
SSL_CHECK_INTERVAL = 3600  # re-check SSL every hour


# =========================================================
# SNAPSHOTS — copies of ORM data so we can release the session
# =========================================================
@dataclass
class ServiceSnapshot:
    id: int
    url: str
    status: str
    failure_count: int
    paused: bool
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


@dataclass
class SettingsSnapshot:
    check_interval: int = 10
    timeout: int = 5
    max_retries: int = 3
    up_latency: int = 200
    degraded_latency: int = 800


# =========================================================
# HELPERS
# =========================================================
def _eff(a, b):
    return a if a is not None else b


def _due_for_check(snap: ServiceSnapshot, now: datetime) -> bool:
    if snap.paused:
        return False
    if snap.last_check is None:
        return True
    elapsed = (now - snap.last_check).total_seconds()
    return elapsed >= snap.check_interval


def _is_in_maintenance(windows, service_id: int, now: datetime) -> bool:
    now_utc = now.astimezone(timezone.utc)
    for w in windows:
        if w.service_id != service_id:
            continue
        start = (
            w.start_at
            if w.start_at.tzinfo
            else w.start_at.replace(tzinfo=timezone.utc)
        )
        end = (
            w.end_at
            if w.end_at.tzinfo
            else w.end_at.replace(tzinfo=timezone.utc)
        )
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


async def _check_ssl(snap: ServiceSnapshot):
    if not snap.url.startswith("https://"):
        return None
    if snap.ssl_last_checked:
        last = (
            snap.ssl_last_checked
            if snap.ssl_last_checked.tzinfo
            else snap.ssl_last_checked.replace(tzinfo=timezone.utc)
        )
        elapsed = (datetime.now(timezone.utc) - last).total_seconds()
        if elapsed < SSL_CHECK_INTERVAL:
            return None
    loop = asyncio.get_event_loop()
    expiry = await loop.run_in_executor(None, _get_ssl_expiry_sync, snap.url)
    return {"expires_at": expiry, "checked_at": datetime.now(timezone.utc)}


# =========================================================
# STATUS RULE
# =========================================================
def calculate_status(
    success,
    latency,
    failure_count,
    snap: ServiceSnapshot,
    http_error=False,
) -> str:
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
# HTTP CHECK (with retry)
# =========================================================
async def _http_check(snap: ServiceSnapshot) -> dict:
    method = (snap.method or "GET").upper()
    headers = snap.request_headers or {}
    body = snap.request_body
    expected_codes = snap.expected_status_codes or []
    keyword = snap.keyword
    last_error = "Unknown"

    for _ in range(snap.max_retries):
        try:
            start = time.perf_counter()
            async with httpx.AsyncClient(
                timeout=snap.timeout, follow_redirects=True
            ) as client:
                response = await client.request(
                    method, snap.url, headers=headers, content=body
                )
            latency = round((time.perf_counter() - start) * 1000, 2)

            ok = (
                response.status_code in expected_codes
                if expected_codes
                else 200 <= response.status_code < 300
            )
            if not ok:
                return {
                    "success": False,
                    "status_code": response.status_code,
                    "error": f"HTTP {response.status_code}",
                    "latency": latency,
                }

            if keyword and keyword not in response.text:
                return {
                    "success": False,
                    "error": f"Keyword '{keyword}' not found",
                    "latency": latency,
                }

            return {"success": True, "latency": latency}

        except httpx.TimeoutException:
            last_error = "Request timed out"
        except httpx.TooManyRedirects:
            return {
                "success": False,
                "error": "Too many redirects",
                "latency": None,
            }
        except httpx.ConnectError as e:
            last_error = f"Connection failed: {e}"
        except Exception as e:
            last_error = str(e)

    return {"success": False, "error": last_error, "latency": None}


# =========================================================
# MAIN MONITOR TICK
# =========================================================
async def _tick():
    now = datetime.now(BR_TZ)

    # Phase 1: Load all data in a read-only session
    async with AsyncSessionLocal() as session:
        svc_result = await session.execute(select(ServiceORM))
        orm_services = svc_result.scalars().all()

        stg_result = await session.execute(
            select(SettingsORM).where(SettingsORM.id == 1)
        )
        settings_orm = stg_result.scalar_one_or_none()
        if not settings_orm:
            return

        maint_result = await session.execute(select(MaintenanceWindowORM))
        maintenance_windows = maint_result.scalars().all()

        g = SettingsSnapshot(
            check_interval=settings_orm.check_interval,
            timeout=settings_orm.timeout,
            max_retries=settings_orm.max_retries,
            up_latency=settings_orm.up_latency,
            degraded_latency=settings_orm.degraded_latency,
        )

        snapshots = [
            ServiceSnapshot(
                id=s.id,
                url=s.url,
                status=s.status,
                failure_count=s.failure_count or 0,
                paused=s.paused,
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
            )
            for s in orm_services
        ]

        # Snapshot maintenance windows (the ORM list will detach)
        maintenance_snap = [
            type(
                "MW",
                (),
                {
                    "service_id": w.service_id,
                    "start_at": w.start_at,
                    "end_at": w.end_at,
                },
            )()
            for w in maintenance_windows
        ]

    due = [
        snap
        for snap in snapshots
        if not snap.paused
        and (_due_for_check(snap, now) or snap.status == "MAINTENANCE")
    ]
    if not due:
        return

    # Phase 2: Do HTTP + SSL checks concurrently (no DB)
    http_results = await asyncio.gather(
        *[_http_check(snap) for snap in due], return_exceptions=True
    )
    ssl_results = await asyncio.gather(
        *[_check_ssl(snap) for snap in due], return_exceptions=True
    )

    # Phase 3: Apply results to DB in a write session
    async with AsyncSessionLocal() as session:
        async with session.begin():
            for snap, http_result, ssl_result in zip(
                due, http_results, ssl_results
            ):
                if isinstance(http_result, Exception):
                    continue

                service = await session.get(ServiceORM, snap.id)
                if service is None:
                    continue

                # Maintenance window check
                in_maint = _is_in_maintenance(maintenance_snap, snap.id, now)
                if in_maint:
                    if service.status != "MAINTENANCE":
                        service.status = "MAINTENANCE"
                        session.add(
                            EventORM(
                                service_id=snap.id,
                                type="MAINTENANCE",
                                created_at=datetime.now(timezone.utc),
                            )
                        )
                    continue

                prev_status = service.status

                if http_result["success"]:
                    service.failure_count = 0
                    service.latency = http_result["latency"]
                    service.last_check = now
                    new_status = calculate_status(
                        True, http_result["latency"], 0, snap
                    )
                else:
                    service.failure_count = (service.failure_count or 0) + 1
                    service.latency = http_result.get("latency")
                    service.last_check = now
                    http_error = "status_code" in http_result
                    new_status = calculate_status(
                        False,
                        service.latency,
                        service.failure_count,
                        snap,
                        http_error,
                    )

                service.status = new_status

                # SSL update
                if ssl_result and not isinstance(ssl_result, Exception):
                    service.ssl_expires_at = ssl_result["expires_at"]
                    service.ssl_last_checked = ssl_result["checked_at"]

                session.add(
                    CheckORM(
                        service_id=snap.id,
                        status=new_status,
                        latency=service.latency,
                        timestamp=now,
                    )
                )

                if prev_status != new_status:
                    session.add(
                        EventORM(
                            service_id=snap.id,
                            type=new_status,
                            created_at=datetime.now(timezone.utc),
                        )
                    )


async def monitor_loop():
    while True:
        try:
            await _tick()
        except Exception as e:
            print(f"[monitor] Error: {e}")
        await asyncio.sleep(1)

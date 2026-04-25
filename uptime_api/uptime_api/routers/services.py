from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import APIRouter, status, HTTPException, Query
from uptime_api.models import Service
from uptime_api.models.maintenance import MaintenanceWindow
from uptime_api.db import db
from uptime_api.services.event_service import create_event

from uptime_api.schemas.services import (
    ServiceSchema,
    ServiceListPublicSchema,
    ServicePublicSchema,
    ServiceConfigSchema,
    MaintenanceWindowCreate,
    MaintenanceWindowPublic,
)

router = APIRouter()

BR_TZ = timezone(timedelta(hours=-3))


# =========================================================
# HELPERS
# =========================================================
def _to_public(s: Service) -> ServicePublicSchema:
    return ServicePublicSchema(
        id=s.id,
        name=s.name,
        url=s.url,
        status=s.status,
        latency=s.latency,
        lastCheck=s.last_check,
        paused=s.paused,
        tags=s.tags,
        method=s.method,
        ssl_expires_at=s.ssl_expires_at,
    )


def _find(service_id: int) -> Service:
    for s in db.services:
        if s.id == service_id:
            return s
    raise HTTPException(status_code=404, detail="Service not found")


def _eff(service_val, global_val):
    return service_val if service_val is not None else global_val


# =========================================================
# CREATE SERVICE
# =========================================================
@router.post("/", response_model=ServicePublicSchema, status_code=status.HTTP_201_CREATED)
async def create_service(service: ServiceSchema):
    new_service = Service(
        id=len(db.services) + 1,
        name=service.name,
        url=service.url,
    )
    new_service.tags = service.tags
    db.services.append(new_service)
    create_event(new_service.id, "STARTED")
    return _to_public(new_service)


# =========================================================
# PAUSE / RESUME
# =========================================================
@router.post("/{service_id}/pause")
async def pause_service(service_id: int):
    s = _find(service_id)
    s.paused = True
    s.status = "PAUSED"
    create_event(service_id, "PAUSED")
    return {"message": "Service paused"}


@router.post("/{service_id}/resume")
async def resume_service(service_id: int):
    s = _find(service_id)
    s.paused = False
    latency = s.latency
    if latency is None:
        s.status = "DOWN"
    elif latency <= _eff(s.up_latency, db.settings.up_latency):
        s.status = "UP"
    elif latency <= _eff(s.degraded_latency, db.settings.degraded_latency):
        s.status = "DEGRADED"
    else:
        s.status = "DOWN"
    create_event(service_id, "RESUMED")
    return {"message": "Service resumed"}


# =========================================================
# LIST / GET
# =========================================================
@router.get("/", status_code=status.HTTP_200_OK, response_model=ServiceListPublicSchema)
async def list_services(tag: Optional[str] = Query(None)):
    services = db.services
    if tag:
        services = [s for s in services if tag in s.tags]
    return {"services": [_to_public(s) for s in services]}


@router.get("/{service_id}", response_model=ServicePublicSchema)
async def get_service(service_id: int):
    return _to_public(_find(service_id))


# =========================================================
# UPDATE SERVICE
# =========================================================
@router.put("/{service_id}", response_model=ServicePublicSchema)
async def update_service(service_id: int, service_data: ServiceSchema):
    s = _find(service_id)
    s.name = service_data.name
    s.url = service_data.url
    s.tags = service_data.tags
    return _to_public(s)


# =========================================================
# DELETE
# =========================================================
@router.delete("/{service_id}", status_code=204)
async def delete_service(service_id: int):
    db.services = [s for s in db.services if s.id != service_id]
    db.checks = [c for c in db.checks if c.service_id != service_id]
    db.events = [e for e in db.events if e["service_id"] != service_id]
    db.maintenance_windows = [
        w for w in db.maintenance_windows if w.service_id != service_id
    ]


# =========================================================
# HISTORY / METRICS
# =========================================================
@router.get("/{service_id}/history")
async def get_service_history(service_id: int):
    history = [
        {"status": c.status, "latency": c.latency, "timestamp": c.timestamp}
        for c in db.checks
        if c.service_id == service_id
    ]
    return {"history": history[-50:]}


@router.get("/{service_id}/metrics")
async def get_service_metrics(service_id: int):
    checks = sorted(
        [c for c in db.checks if c.service_id == service_id],
        key=lambda x: x.timestamp,
    )
    return {
        "serviceId": service_id,
        "checks": [
            {"status": c.status, "latency": c.latency, "timestamp": c.timestamp}
            for c in checks[-100:]
        ],
    }


# =========================================================
# SUMMARY — with period support
# =========================================================
@router.get("/{service_id}/summary")
async def get_service_summary(
    service_id: int,
    period: str = Query("all", pattern="^(24h|7d|30d|all)$"),
):
    all_checks = [c for c in db.checks if c.service_id == service_id]

    if not all_checks:
        return {
            "uptime": 100, "totalChecks": 0, "downChecks": 0,
            "periods": {"24h": 100, "7d": 100, "30d": 100},
        }

    def _uptime(checks):
        if not checks:
            return 100.0
        total = len(checks)
        down = sum(1 for c in checks if c.status == "DOWN")
        degraded = sum(1 for c in checks if c.status == "DEGRADED")
        return round(((total - down - degraded) / total) * 100, 2)

    now = datetime.now(BR_TZ)

    def _since(hours):
        cutoff = now - timedelta(hours=hours)
        return [
            c for c in all_checks
            if c.timestamp.astimezone(timezone.utc) >= cutoff.astimezone(timezone.utc)
        ]

    # filter for requested period
    if period == "24h":
        checks = _since(24)
    elif period == "7d":
        checks = _since(24 * 7)
    elif period == "30d":
        checks = _since(24 * 30)
    else:
        checks = all_checks

    total = len(checks)
    down = sum(1 for c in checks if c.status == "DOWN")

    return {
        "uptime": _uptime(checks),
        "totalChecks": total,
        "downChecks": down,
        "periods": {
            "24h": _uptime(_since(24)),
            "7d": _uptime(_since(24 * 7)),
            "30d": _uptime(_since(24 * 30)),
        },
    }


# =========================================================
# EVENTS
# =========================================================
@router.get("/{service_id}/events")
async def get_service_events(service_id: int):
    events = [e for e in db.events if e["service_id"] == service_id]
    return {"events": events[-20:]}


# =========================================================
# SERVICE CONFIG
# =========================================================
@router.get("/{service_id}/config")
async def get_service_config(service_id: int):
    s = _find(service_id)
    g = db.settings
    return {
        "check_interval": s.check_interval,
        "timeout": s.timeout,
        "max_retries": s.max_retries,
        "up_latency": s.up_latency,
        "degraded_latency": s.degraded_latency,
        "method": s.method,
        "expected_status_codes": s.expected_status_codes,
        "keyword": s.keyword,
        "request_headers": s.request_headers,
        "request_body": s.request_body,
        "effective": {
            "check_interval": _eff(s.check_interval, g.check_interval),
            "timeout": _eff(s.timeout, g.timeout),
            "max_retries": _eff(s.max_retries, g.max_retries),
            "up_latency": _eff(s.up_latency, g.up_latency),
            "degraded_latency": _eff(s.degraded_latency, g.degraded_latency),
        },
    }


@router.put("/{service_id}/config")
async def update_service_config(service_id: int, config: ServiceConfigSchema):
    s = _find(service_id)
    s.check_interval = config.check_interval
    s.timeout = config.timeout
    s.max_retries = config.max_retries
    s.up_latency = config.up_latency
    s.degraded_latency = config.degraded_latency
    s.method = config.method
    s.expected_status_codes = config.expected_status_codes
    s.keyword = config.keyword
    s.request_headers = config.request_headers
    s.request_body = config.request_body
    return {"message": "Config updated"}


# =========================================================
# MAINTENANCE WINDOWS
# =========================================================
def _window_to_public(w: MaintenanceWindow, now: datetime) -> MaintenanceWindowPublic:
    return MaintenanceWindowPublic(
        id=w.id,
        service_id=w.service_id,
        start_at=w.start_at,
        end_at=w.end_at,
        reason=w.reason,
        created_at=w.created_at,
        active=w.start_at <= now <= w.end_at,
    )


@router.get("/{service_id}/maintenance")
async def list_maintenance_windows(service_id: int):
    _find(service_id)
    now = datetime.now(timezone.utc)
    windows = [
        _window_to_public(w, now)
        for w in db.maintenance_windows
        if w.service_id == service_id
    ]
    windows.sort(key=lambda w: w.start_at)
    return {"windows": windows}


@router.post("/{service_id}/maintenance", status_code=status.HTTP_201_CREATED)
async def create_maintenance_window(service_id: int, data: MaintenanceWindowCreate):
    _find(service_id)
    now = datetime.now(timezone.utc)

    # Make datetimes timezone-aware (assume UTC if naive)
    start = data.start_at if data.start_at.tzinfo else data.start_at.replace(tzinfo=timezone.utc)
    end = data.end_at if data.end_at.tzinfo else data.end_at.replace(tzinfo=timezone.utc)

    window = MaintenanceWindow(
        id=db.maintenance_id,
        service_id=service_id,
        start_at=start,
        end_at=end,
        reason=data.reason,
        created_at=now,
    )
    db.maintenance_windows.append(window)
    db.maintenance_id += 1
    return _window_to_public(window, now)


@router.delete("/{service_id}/maintenance/{window_id}", status_code=204)
async def delete_maintenance_window(service_id: int, window_id: int):
    original = len(db.maintenance_windows)
    db.maintenance_windows = [
        w for w in db.maintenance_windows
        if not (w.service_id == service_id and w.id == window_id)
    ]
    if len(db.maintenance_windows) == original:
        raise HTTPException(status_code=404, detail="Maintenance window not found")

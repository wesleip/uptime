from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db
from uptime_api.database.models import (
    CheckORM,
    EventORM,
    MaintenanceWindowORM,
    ServiceORM,
    SettingsORM,
    UserORM,
)
from uptime_api.schemas.services import (
    MaintenanceWindowCreate,
    MaintenanceWindowPublic,
    ServiceConfigSchema,
    ServiceListPublicSchema,
    ServicePublicSchema,
    ServiceSchema,
)

router = APIRouter()

BR_TZ = timezone(timedelta(hours=-3))


# =========================================================
# HELPERS
# =========================================================
def _to_public(s: ServiceORM, creator_username: Optional[str] = None) -> ServicePublicSchema:
    return ServicePublicSchema(
        id=s.id,
        name=s.name,
        url=s.url,
        status=s.status,
        latency=s.latency,
        lastCheck=s.last_check,
        paused=s.paused,
        tags=s.tags or [],
        method=s.method,
        ssl_expires_at=s.ssl_expires_at,
        created_by=s.created_by,
        creator_username=creator_username,
    )


async def _find(db: AsyncSession, service_id: int) -> ServiceORM:
    result = await db.execute(
        select(ServiceORM).where(ServiceORM.id == service_id)
    )
    s = result.scalar_one_or_none()
    if s is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return s


def _eff(service_val, global_val):
    return service_val if service_val is not None else global_val


# =========================================================
# CREATE SERVICE
# =========================================================
@router.post(
    "/", response_model=ServicePublicSchema, status_code=status.HTTP_201_CREATED
)
async def create_service(
    service: ServiceSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    new_service = ServiceORM(
        name=service.name,
        url=service.url,
        tags=service.tags,
        created_by=current_user.id,
    )
    db.add(new_service)
    await db.commit()
    await db.refresh(new_service)

    db.add(
        EventORM(
            service_id=new_service.id,
            type="STARTED",
            created_at=datetime.now(timezone.utc),
        )
    )
    await db.commit()
    return _to_public(new_service)


# =========================================================
# LIST / GET
# =========================================================
@router.get(
    "/", status_code=status.HTTP_200_OK, response_model=ServiceListPublicSchema
)
async def list_services(
    tag: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(ServiceORM))
    services = result.scalars().all()
    if tag:
        services = [s for s in services if tag in (s.tags or [])]

    creator_ids = {s.created_by for s in services if s.created_by is not None}
    usernames: dict[int, str] = {}
    if creator_ids:
        u_result = await db.execute(select(UserORM).where(UserORM.id.in_(creator_ids)))
        for u in u_result.scalars().all():
            usernames[u.id] = u.username

    return {"services": [_to_public(s, usernames.get(s.created_by)) for s in services]}


@router.get("/{service_id}", response_model=ServicePublicSchema)
async def get_service(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
    username: Optional[str] = None
    if s.created_by is not None:
        u_result = await db.execute(select(UserORM).where(UserORM.id == s.created_by))
        u = u_result.scalar_one_or_none()
        username = u.username if u else None
    return _to_public(s, username)


# =========================================================
# UPDATE SERVICE
# =========================================================
@router.put("/{service_id}", response_model=ServicePublicSchema)
async def update_service(
    service_id: int,
    service_data: ServiceSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
    if current_user.role != "admin" and s.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    s.name = service_data.name
    s.url = service_data.url
    s.tags = service_data.tags
    await db.commit()
    await db.refresh(s)
    return _to_public(s)


# =========================================================
# DELETE
# =========================================================
@router.delete("/{service_id}", status_code=204)
async def delete_service(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
    if current_user.role != "admin" and s.created_by != current_user.id:
        raise HTTPException(
            status_code=403, detail="Not authorized to delete this service"
        )
    await db.delete(s)
    await db.commit()


# =========================================================
# PAUSE / RESUME
# =========================================================
@router.post("/{service_id}/pause")
async def pause_service(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
    s.paused = True
    s.status = "PAUSED"
    db.add(
        EventORM(
            service_id=s.id,
            type="PAUSED",
            created_at=datetime.now(timezone.utc),
        )
    )
    await db.commit()
    return {"message": "Service paused"}


@router.post("/{service_id}/resume")
async def resume_service(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
    s.paused = False
    db.add(
        EventORM(
            service_id=s.id,
            type="RESUMED",
            created_at=datetime.now(timezone.utc),
        )
    )
    await db.commit()
    return {"message": "Service resumed"}


# =========================================================
# HISTORY / METRICS
# =========================================================
@router.get("/{service_id}/history")
async def get_service_history(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    result = await db.execute(
        select(CheckORM)
        .where(CheckORM.service_id == service_id)
        .order_by(CheckORM.timestamp.desc())
        .limit(50)
    )
    checks = result.scalars().all()
    return {
        "history": [
            {"status": c.status, "latency": c.latency, "timestamp": c.timestamp}
            for c in reversed(checks)
        ]
    }


@router.get("/{service_id}/metrics")
async def get_service_metrics(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    result = await db.execute(
        select(CheckORM)
        .where(CheckORM.service_id == service_id)
        .order_by(CheckORM.timestamp.asc())
        .limit(100)
    )
    checks = result.scalars().all()
    return {
        "serviceId": service_id,
        "checks": [
            {"status": c.status, "latency": c.latency, "timestamp": c.timestamp}
            for c in checks
        ],
    }


# =========================================================
# SUMMARY
# =========================================================
@router.get("/{service_id}/summary")
async def get_service_summary(
    service_id: int,
    period: str = Query("all", pattern="^(24h|7d|30d|all)$"),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    all_checks_result = await db.execute(
        select(CheckORM).where(CheckORM.service_id == service_id)
    )
    all_checks = all_checks_result.scalars().all()

    if not all_checks:
        return {
            "uptime": 100,
            "totalChecks": 0,
            "downChecks": 0,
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
            c
            for c in all_checks
            if c.timestamp.astimezone(timezone.utc)
            >= cutoff.astimezone(timezone.utc)
        ]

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
async def get_service_events(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    result = await db.execute(
        select(EventORM)
        .where(EventORM.service_id == service_id)
        .order_by(EventORM.created_at.desc())
        .limit(20)
    )
    events = result.scalars().all()
    return {
        "events": [
            {
                "id": e.id,
                "service_id": e.service_id,
                "type": e.type,
                "created_at": e.created_at,
                "metadata": e.event_metadata,
            }
            for e in reversed(events)
        ]
    }


# =========================================================
# SERVICE CONFIG
# =========================================================
@router.get("/{service_id}/config")
async def get_service_config(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
    g_result = await db.execute(select(SettingsORM).where(SettingsORM.id == 1))
    g = g_result.scalar_one()
    return {
        "check_interval": s.check_interval,
        "timeout": s.timeout,
        "max_retries": s.max_retries,
        "up_latency": s.up_latency,
        "degraded_latency": s.degraded_latency,
        "method": s.method,
        "expected_status_codes": s.expected_status_codes or [],
        "keyword": s.keyword,
        "request_headers": s.request_headers or {},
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
async def update_service_config(
    service_id: int,
    config: ServiceConfigSchema,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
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
    await db.commit()
    return {"message": "Config updated"}


# =========================================================
# MAINTENANCE WINDOWS
# =========================================================
def _window_to_public(
    w: MaintenanceWindowORM, now: datetime
) -> MaintenanceWindowPublic:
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
async def list_maintenance_windows(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(MaintenanceWindowORM).where(
            MaintenanceWindowORM.service_id == service_id
        )
    )
    windows = result.scalars().all()
    return {
        "windows": sorted(
            [_window_to_public(w, now) for w in windows],
            key=lambda w: w.start_at,
        )
    }


@router.post(
    "/{service_id}/maintenance", status_code=status.HTTP_201_CREATED
)
async def create_maintenance_window(
    service_id: int,
    data: MaintenanceWindowCreate,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    now = datetime.now(timezone.utc)

    start = (
        data.start_at
        if data.start_at.tzinfo
        else data.start_at.replace(tzinfo=timezone.utc)
    )
    end = (
        data.end_at
        if data.end_at.tzinfo
        else data.end_at.replace(tzinfo=timezone.utc)
    )

    w = MaintenanceWindowORM(
        service_id=service_id,
        start_at=start,
        end_at=end,
        reason=data.reason,
        created_at=now,
    )
    db.add(w)
    await db.commit()
    await db.refresh(w)
    return _window_to_public(w, now)


@router.delete("/{service_id}/maintenance/{window_id}", status_code=204)
async def delete_maintenance_window(
    service_id: int,
    window_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(
        select(MaintenanceWindowORM).where(
            MaintenanceWindowORM.service_id == service_id,
            MaintenanceWindowORM.id == window_id,
        )
    )
    w = result.scalar_one_or_none()
    if w is None:
        raise HTTPException(
            status_code=404, detail="Maintenance window not found"
        )
    await db.delete(w)
    await db.commit()

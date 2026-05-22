import bcrypt
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from pydantic import BaseModel
from uptime_api.auth.dependencies import get_current_user, get_db, require_admin
from uptime_api.limiter import limiter
from uptime_api.utils.audit import audit as _audit
from uptime_api.utils.deps import validate_depends_on
from uptime_api.database.models import (
    CheckORM,
    EventORM,
    IncidentORM,
    MaintenanceWindowORM,
    ServiceGroupORM,
    ServiceORM,
    SettingsORM,
    StatusPageORM,
    UserORM,
)
from uptime_api.schemas.services import (
    BatchIdsSchema,
    BulkConfigSchema,
    IncidentCreate,
    IncidentPublic,
    IncidentUpdateCreate,
    MaintenanceWindowCreate,
    MaintenanceWindowPublic,
    ServiceConfigSchema,
    ServiceListPublicSchema,
    ServicePublicSchema,
    ServiceSchema,
    StatusPageCreate,
    StatusPagePublic,
)

router = APIRouter()

BR_TZ = timezone(timedelta(hours=-3))




# =========================================================
# HELPERS
# =========================================================
def _to_public(
    s: ServiceORM,
    creator_username: Optional[str] = None,
    creator_area: Optional[str] = None,
    group_name: Optional[str] = None,
    group_color: Optional[str] = None,
    depends_on_name: Optional[str] = None,
    is_affected: bool = False,
    sla_met: Optional[bool] = None,
) -> ServicePublicSchema:
    return ServicePublicSchema(
        id=s.id,
        name=s.name,
        url=s.url,
        status=s.status,
        latency=s.latency,
        lastCheck=s.last_check,
        paused=s.paused,
        tags=s.tags or [],
        group_id=s.group_id,
        group_name=group_name,
        group_color=group_color,
        method=s.method,
        monitor_type=s.monitor_type or "HTTP",
        tcp_port=s.tcp_port,
        ssl_expires_at=s.ssl_expires_at,
        domain_expires_at=s.domain_expires_at,
        created_by=s.created_by,
        creator_username=creator_username,
        creator_area=creator_area,
        dns_record_type=s.dns_record_type or "A",
        dns_expected_ip=s.dns_expected_ip,
        ssl_alert_threshold=s.ssl_alert_threshold if s.ssl_alert_threshold is not None else 30,
        slack_webhook_url=s.slack_webhook_url,
        discord_webhook_url=s.discord_webhook_url,
        teams_webhook_url=s.teams_webhook_url,
        notes=s.notes,
        sla_target=s.sla_target,
        sla_met=sla_met,
        depends_on=s.depends_on,
        depends_on_name=depends_on_name,
        is_affected=is_affected,
        priority=s.priority or "medium",
        heartbeat_token=s.heartbeat_token,
        last_ping=s.last_ping,
        min_locations_down=s.min_locations_down if s.min_locations_down is not None else 1,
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
    if service.depends_on is not None:
        await validate_depends_on(db, service.depends_on)

    new_service = ServiceORM(
        name=service.name,
        url=service.url,
        tags=service.tags,
        group_id=service.group_id,
        depends_on=service.depends_on,
        monitor_type=service.monitor_type,
        tcp_port=service.tcp_port,
        dns_record_type=service.dns_record_type,
        dns_expected_ip=service.dns_expected_ip,
        ssl_alert_threshold=service.ssl_alert_threshold,
        slack_webhook_url=service.slack_webhook_url,
        discord_webhook_url=service.discord_webhook_url,
        teams_webhook_url=service.teams_webhook_url,
        notes=service.notes,
        sla_target=service.sla_target,
        priority=service.priority,
        min_locations_down=max(1, service.min_locations_down),
        created_by=current_user.id,
        heartbeat_token=secrets.token_urlsafe(32) if service.monitor_type == "HEARTBEAT" else None,
    )
    db.add(new_service)
    await db.commit()
    await db.refresh(new_service)

    db.add(EventORM(service_id=new_service.id, type="STARTED",
                    created_at=datetime.now(timezone.utc)))
    _audit(db, current_user, "CREATED", new_service.id, new_service.name)
    await db.commit()
    return _to_public(new_service)


# =========================================================
# BULK IMPORT
# =========================================================
class ImportServicesPayload(BaseModel):
    services: list[ServiceSchema]


class ImportResult(BaseModel):
    created: int
    errors: list[dict]


@router.post("/import", response_model=ImportResult, status_code=status.HTTP_200_OK)
@limiter.limit("10/minute")
async def import_services(
    request: Request,
    payload: ImportServicesPayload,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    created = 0
    errors: list[dict] = []

    for idx, svc in enumerate(payload.services):
        try:
            new_service = ServiceORM(
                name=svc.name,
                url=svc.url,
                tags=svc.tags,
                group_id=svc.group_id,
                depends_on=svc.depends_on,
                monitor_type=svc.monitor_type,
                tcp_port=svc.tcp_port,
                dns_record_type=svc.dns_record_type,
                dns_expected_ip=svc.dns_expected_ip,
                ssl_alert_threshold=svc.ssl_alert_threshold,
                slack_webhook_url=svc.slack_webhook_url,
                discord_webhook_url=svc.discord_webhook_url,
                teams_webhook_url=svc.teams_webhook_url,
                notes=svc.notes,
                sla_target=svc.sla_target,
                priority=svc.priority,
                min_locations_down=max(1, svc.min_locations_down),
                created_by=current_user.id,
            )
            db.add(new_service)
            await db.flush()
            db.add(EventORM(service_id=new_service.id, type="STARTED",
                            created_at=datetime.now(timezone.utc)))
            _audit(db, current_user, "CREATED", new_service.id, new_service.name)
            await db.commit()
            created += 1
        except Exception as exc:
            await db.rollback()
            errors.append({"row": idx + 1, "name": svc.name, "error": str(exc)})

    return {"created": created, "errors": errors}


# =========================================================
# LIST / GET
# =========================================================
@router.get(
    "/", status_code=status.HTTP_200_OK, response_model=ServiceListPublicSchema
)
async def list_services(
    tag: Optional[str] = Query(None),
    group_id: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    _PRIORITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}

    result = await db.execute(select(ServiceORM))
    services = result.scalars().all()
    if tag:
        services = [s for s in services if tag in (s.tags or [])]
    if group_id is not None:
        services = [s for s in services if s.group_id == group_id]
    services = sorted(services, key=lambda s: _PRIORITY_ORDER.get(s.priority or "medium", 2))

    creator_ids = {s.created_by for s in services if s.created_by is not None}
    usernames: dict[int, str] = {}
    areas: dict[int, str] = {}
    if creator_ids:
        u_result = await db.execute(select(UserORM).where(UserORM.id.in_(creator_ids)))
        for u in u_result.scalars().all():
            usernames[u.id] = u.username
            areas[u.id] = u.area

    group_ids = {s.group_id for s in services if s.group_id is not None}
    group_names: dict[int, str] = {}
    group_colors: dict[int, str] = {}
    if group_ids:
        g_result = await db.execute(select(ServiceGroupORM).where(ServiceGroupORM.id.in_(group_ids)))
        for g in g_result.scalars().all():
            group_names[g.id] = g.name
            group_colors[g.id] = g.color

    # Build a map of all service statuses/names for dependency resolution
    all_svc_map: dict[int, ServiceORM] = {s.id: s for s in services}
    # Also fetch any parent services not in the current filtered list
    parent_ids = {s.depends_on for s in services if s.depends_on and s.depends_on not in all_svc_map}
    if parent_ids:
        p_result = await db.execute(select(ServiceORM).where(ServiceORM.id.in_(parent_ids)))
        for p in p_result.scalars().all():
            all_svc_map[p.id] = p

    # Batch uptime calculation (last 30 days) for SLA met/violated badges
    since_30 = datetime.now(timezone.utc) - timedelta(days=30)
    agg_result = await db.execute(
        select(
            CheckORM.service_id,
            func.count().label("total"),
            func.count(case((CheckORM.status == "DOWN", 1))).label("down_c"),
            func.count(case((CheckORM.status == "DEGRADED", 1))).label("degraded_c"),
        )
        .where(CheckORM.timestamp >= since_30)
        .group_by(CheckORM.service_id)
    )
    uptime_map: dict[int, float] = {
        row.service_id: ((row.total - row.down_c - row.degraded_c) / row.total) * 100
        for row in agg_result
    }

    def _sla_met(s: ServiceORM) -> Optional[bool]:
        if s.sla_target is None:
            return None
        return uptime_map.get(s.id, 100.0) >= s.sla_target

    def _affected(s: ServiceORM) -> bool:
        if not s.depends_on:
            return False
        parent = all_svc_map.get(s.depends_on)
        return parent is not None and parent.status in ("DOWN", "DEGRADED")

    return {
        "services": [
            _to_public(
                s,
                usernames.get(s.created_by),
                areas.get(s.created_by),
                group_names.get(s.group_id) if s.group_id else None,
                group_colors.get(s.group_id) if s.group_id else None,
                depends_on_name=all_svc_map[s.depends_on].name if s.depends_on and s.depends_on in all_svc_map else None,
                is_affected=_affected(s),
                sla_met=_sla_met(s),
            )
            for s in services
        ]
    }


# =========================================================
# STATUS PAGES  (must come before /{service_id} routes)
# =========================================================
@router.get("/status-pages", tags=["status-pages"])
async def list_status_pages(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(StatusPageORM))
    pages = result.scalars().all()

    all_ids = {sid for p in pages for sid in (p.service_ids or [])}
    existing_ids: set[int] = set()
    if all_ids:
        svc_result = await db.execute(
            select(ServiceORM.id).where(ServiceORM.id.in_(all_ids))
        )
        existing_ids = {row[0] for row in svc_result.all()}

    return {"pages": [StatusPagePublic(
        id=p.id, slug=p.slug, title=p.title,
        description=p.description,
        service_ids=[sid for sid in (p.service_ids or []) if sid in existing_ids],
        logo_url=p.logo_url,
        primary_color=p.primary_color,
        custom_domain=p.custom_domain,
        is_protected=bool(p.password_hash),
    ) for p in pages]}


@router.post("/status-pages", status_code=status.HTTP_201_CREATED, tags=["status-pages"])
async def create_status_page(
    data: StatusPageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    existing = await db.execute(
        select(StatusPageORM).where(StatusPageORM.slug == data.slug)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Slug already in use")
    if data.custom_domain:
        dup = await db.execute(
            select(StatusPageORM).where(StatusPageORM.custom_domain == data.custom_domain)
        )
        if dup.scalar_one_or_none():
            raise HTTPException(status_code=409, detail="Custom domain already in use")
    pw_hash = bcrypt.hashpw(data.password.encode(), bcrypt.gensalt()).decode() if data.password else None
    page = StatusPageORM(
        slug=data.slug,
        title=data.title,
        description=data.description,
        service_ids=data.service_ids,
        created_by=current_user.id,
        logo_url=data.logo_url,
        primary_color=data.primary_color,
        custom_domain=data.custom_domain or None,
        password_hash=pw_hash,
    )
    db.add(page)
    await db.commit()
    await db.refresh(page)
    return StatusPagePublic(id=page.id, slug=page.slug, title=page.title,
                            description=page.description, service_ids=page.service_ids or [],
                            logo_url=page.logo_url, primary_color=page.primary_color,
                            custom_domain=page.custom_domain, is_protected=bool(page.password_hash))


@router.put("/status-pages/{page_id}", tags=["status-pages"])
async def update_status_page(
    page_id: int,
    data: StatusPageCreate,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(StatusPageORM).where(StatusPageORM.id == page_id))
    page = result.scalar_one_or_none()
    if not page:
        raise HTTPException(status_code=404, detail="Status page not found")
    if data.custom_domain and data.custom_domain != page.custom_domain:
        dup = await db.execute(
            select(StatusPageORM).where(StatusPageORM.custom_domain == data.custom_domain)
        )
        if dup.scalar_one_or_none():
            raise HTTPException(status_code=409, detail="Custom domain already in use")
    page.title = data.title
    page.description = data.description
    page.service_ids = data.service_ids
    page.logo_url = data.logo_url
    page.primary_color = data.primary_color
    page.custom_domain = data.custom_domain or None
    # password: None → keep existing; "" → clear; non-empty → re-hash
    if data.password is not None:
        page.password_hash = (
            bcrypt.hashpw(data.password.encode(), bcrypt.gensalt()).decode()
            if data.password else None
        )
    await db.commit()
    return StatusPagePublic(id=page.id, slug=page.slug, title=page.title,
                            description=page.description, service_ids=page.service_ids or [],
                            logo_url=page.logo_url, primary_color=page.primary_color,
                            custom_domain=page.custom_domain, is_protected=bool(page.password_hash))


@router.delete("/status-pages/{page_id}", status_code=204, tags=["status-pages"])
async def delete_status_page_route(
    page_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(StatusPageORM).where(StatusPageORM.id == page_id))
    page = result.scalar_one_or_none()
    if not page:
        raise HTTPException(status_code=404, detail="Status page not found")
    await db.delete(page)
    await db.commit()


@router.get("/{service_id}/dependents")
async def get_dependents(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(ServiceORM).where(ServiceORM.depends_on == service_id))
    deps = result.scalars().all()
    return {"dependents": [{"id": d.id, "name": d.name, "status": d.status, "url": d.url} for d in deps]}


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

    depends_on_name: Optional[str] = None
    is_affected = False
    if s.depends_on is not None:
        p_result = await db.execute(select(ServiceORM).where(ServiceORM.id == s.depends_on))
        parent = p_result.scalar_one_or_none()
        if parent:
            depends_on_name = parent.name
            is_affected = parent.status in ("DOWN", "DEGRADED")

    return _to_public(s, username, depends_on_name=depends_on_name, is_affected=is_affected)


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

    if service_data.depends_on is not None:
        if service_data.depends_on == s.id:
            raise HTTPException(status_code=400, detail="A service cannot depend on itself")
        await validate_depends_on(db, service_data.depends_on, service_id=s.id)

    _tracked = ["name", "url", "tags", "group_id", "depends_on", "monitor_type", "tcp_port",
                "dns_record_type", "dns_expected_ip", "ssl_alert_threshold",
                "slack_webhook_url", "discord_webhook_url", "teams_webhook_url",
                "notes", "sla_target", "priority", "min_locations_down"]
    old_vals = {f: getattr(s, f) for f in _tracked}

    s.name = service_data.name
    s.url = service_data.url
    s.tags = service_data.tags
    s.group_id = service_data.group_id
    s.depends_on = service_data.depends_on
    s.monitor_type = service_data.monitor_type
    s.tcp_port = service_data.tcp_port
    s.dns_record_type = service_data.dns_record_type
    s.dns_expected_ip = service_data.dns_expected_ip
    s.ssl_alert_threshold = service_data.ssl_alert_threshold
    s.slack_webhook_url = service_data.slack_webhook_url
    s.discord_webhook_url = service_data.discord_webhook_url
    s.teams_webhook_url = service_data.teams_webhook_url
    s.notes = service_data.notes
    s.sla_target = service_data.sla_target
    s.priority = service_data.priority
    s.min_locations_down = max(1, service_data.min_locations_down)
    # Auto-generate token when switching to HEARTBEAT type
    if service_data.monitor_type == "HEARTBEAT" and not s.heartbeat_token:
        s.heartbeat_token = secrets.token_urlsafe(32)

    new_vals = {f: getattr(s, f) for f in _tracked}
    diff = {k: {"from": old_vals[k], "to": new_vals[k]}
            for k in _tracked if old_vals[k] != new_vals[k]}

    _audit(db, current_user, "UPDATED", s.id, s.name, diff if diff else None)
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
    _audit(db, current_user, "DELETED", s.id, s.name)
    await db.delete(s)
    await db.commit()


# =========================================================
# BATCH OPERATIONS
# =========================================================
@router.post("/batch/pause")
async def batch_pause(
    payload: BatchIdsSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    result = await db.execute(select(ServiceORM).where(ServiceORM.id.in_(payload.ids)))
    services = result.scalars().all()
    now = datetime.now(timezone.utc)
    for s in services:
        s.paused = True
        s.status = "PAUSED"
        db.add(EventORM(service_id=s.id, type="PAUSED", created_at=now))
        _audit(db, current_user, "BATCH_PAUSED", s.id, s.name)
    await db.commit()
    return {"updated": len(services)}


@router.post("/batch/resume")
async def batch_resume(
    payload: BatchIdsSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    result = await db.execute(select(ServiceORM).where(ServiceORM.id.in_(payload.ids)))
    services = result.scalars().all()
    now = datetime.now(timezone.utc)
    for s in services:
        s.paused = False
        db.add(EventORM(service_id=s.id, type="RESUMED", created_at=now))
        _audit(db, current_user, "BATCH_RESUMED", s.id, s.name)
    await db.commit()
    return {"updated": len(services)}


@router.post("/batch/delete")
async def batch_delete(
    payload: BatchIdsSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(ServiceORM).where(ServiceORM.id.in_(payload.ids)))
    services = result.scalars().all()
    deleted = skipped = 0
    for s in services:
        if current_user.role != "admin" and s.created_by != current_user.id:
            skipped += 1
            continue
        _audit(db, current_user, "BATCH_DELETED", s.id, s.name)
        await db.delete(s)
        deleted += 1
    await db.commit()
    return {"deleted": deleted, "skipped": skipped}


@router.post("/batch/config")
async def batch_config(
    payload: BulkConfigSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    result = await db.execute(select(ServiceORM).where(ServiceORM.id.in_(payload.ids)))
    services = result.scalars().all()

    fields = {
        "check_interval": payload.check_interval,
        "timeout": payload.timeout,
        "max_retries": payload.max_retries,
        "up_latency": payload.up_latency,
        "degraded_latency": payload.degraded_latency,
    }
    applied = {k: v for k, v in fields.items() if v is not None}
    if not applied:
        raise HTTPException(status_code=400, detail="No config fields provided")

    for s in services:
        for field, value in applied.items():
            setattr(s, field, value)
        _audit(db, current_user, "BATCH_CONFIG", s.id, s.name, applied)

    await db.commit()
    return {"updated": len(services), "fields": list(applied.keys())}


# =========================================================
# PAUSE / RESUME
# =========================================================
@router.post("/{service_id}/pause")
async def pause_service(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
    s.paused = True
    s.status = "PAUSED"
    db.add(EventORM(service_id=s.id, type="PAUSED",
                    created_at=datetime.now(timezone.utc)))
    _audit(db, current_user, "PAUSED", s.id, s.name)
    await db.commit()
    return {"message": "Service paused"}


@router.post("/{service_id}/resume")
async def resume_service(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    s = await _find(db, service_id)
    s.paused = False
    db.add(EventORM(service_id=s.id, type="RESUMED",
                    created_at=datetime.now(timezone.utc)))
    _audit(db, current_user, "RESUMED", s.id, s.name)
    await db.commit()
    return {"message": "Service resumed"}


# =========================================================
# CLONE
# =========================================================
@router.post("/{service_id}/clone", response_model=ServicePublicSchema, status_code=status.HTTP_201_CREATED)
async def clone_service(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    s = await _find(db, service_id)
    clone = ServiceORM(
        name=f"Copy of {s.name}",
        url=s.url,
        tags=list(s.tags or []),
        group_id=s.group_id,
        depends_on=s.depends_on,
        monitor_type=s.monitor_type,
        tcp_port=s.tcp_port,
        dns_record_type=s.dns_record_type,
        dns_expected_ip=s.dns_expected_ip,
        ssl_alert_threshold=s.ssl_alert_threshold,
        slack_webhook_url=s.slack_webhook_url,
        discord_webhook_url=s.discord_webhook_url,
        teams_webhook_url=s.teams_webhook_url,
        notes=s.notes,
        sla_target=s.sla_target,
        priority=s.priority,
        min_locations_down=s.min_locations_down if s.min_locations_down is not None else 1,
        created_by=current_user.id,
    )
    db.add(clone)
    await db.commit()
    await db.refresh(clone)
    db.add(EventORM(service_id=clone.id, type="STARTED", created_at=datetime.now(timezone.utc)))
    _audit(db, current_user, "CLONED", clone.id, clone.name, {"cloned_from": service_id})
    await db.commit()
    return _to_public(clone)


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
# RELIABILITY METRICS (MTTR / MTBF)
# =========================================================
@router.get("/{service_id}/reliability")
async def get_reliability_metrics(
    service_id: int,
    period: str = Query("all", pattern="^(24h|7d|30d|all)$"),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    now = datetime.now(timezone.utc)
    cutoffs = {
        "24h": timedelta(hours=24),
        "7d": timedelta(days=7),
        "30d": timedelta(days=30),
    }

    q = (
        select(EventORM)
        .where(
            EventORM.service_id == service_id,
            EventORM.type.in_(["DOWN", "DEGRADED", "UP"]),
        )
        .order_by(EventORM.created_at.asc())
    )
    if period in cutoffs:
        q = q.where(EventORM.created_at >= now - cutoffs[period])

    result = await db.execute(q)
    events = result.scalars().all()

    if not events:
        return {"mttr_minutes": None, "mtbf_hours": None, "incidents": 0}

    # Pair each failure start (DOWN/DEGRADED) with its recovery (UP)
    recovery_durations: list[float] = []
    incident_starts: list[datetime] = []
    in_incident: datetime | None = None

    for ev in events:
        if ev.type in ("DOWN", "DEGRADED") and in_incident is None:
            in_incident = ev.created_at
            incident_starts.append(in_incident)
        elif ev.type == "UP" and in_incident is not None:
            recovery_durations.append((ev.created_at - in_incident).total_seconds())
            in_incident = None

    n_incidents = len(incident_starts)
    if n_incidents == 0:
        return {"mttr_minutes": None, "mtbf_hours": None, "incidents": 0}

    # MTTR = mean of completed recovery durations
    mttr_minutes: float | None = None
    if recovery_durations:
        mttr_minutes = round(sum(recovery_durations) / len(recovery_durations) / 60, 1)

    # MTBF = total uptime in the period / number of failures
    period_start = (now - cutoffs[period]) if period in cutoffs else events[0].created_at
    period_seconds = (now - period_start).total_seconds()
    total_downtime = sum(recovery_durations)
    uptime_seconds = max(0.0, period_seconds - total_downtime)
    mtbf_hours = round(uptime_seconds / n_incidents / 3600, 2)

    return {
        "mttr_minutes": mttr_minutes,
        "mtbf_hours": mtbf_hours,
        "incidents": n_incidents,
    }


# =========================================================
# LATENCY PERCENTILES
# =========================================================
@router.get("/{service_id}/latency-percentiles")
async def get_latency_percentiles(
    service_id: int,
    period: str = Query("all", pattern="^(24h|7d|30d|all)$"),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    now = datetime.now(timezone.utc)
    cutoffs = {
        "24h": timedelta(hours=24),
        "7d": timedelta(days=7),
        "30d": timedelta(days=30),
    }

    q = (
        select(CheckORM.latency)
        .where(CheckORM.service_id == service_id)
        .where(CheckORM.latency.isnot(None))
    )
    if period in cutoffs:
        q = q.where(CheckORM.timestamp >= now - cutoffs[period])

    result = await db.execute(q)
    values = sorted(row[0] for row in result.all())

    if not values:
        return {"p50": None, "p90": None, "p99": None, "count": 0}

    def _percentile(data: list, p: float) -> float:
        idx = (len(data) - 1) * p / 100
        lo = int(idx)
        hi = min(lo + 1, len(data) - 1)
        return round(data[lo] + (data[hi] - data[lo]) * (idx - lo), 1)

    return {
        "p50": _percentile(values, 50),
        "p90": _percentile(values, 90),
        "p99": _percentile(values, 99),
        "count": len(values),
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
        title=w.title or "Scheduled Maintenance",
        start_at=w.start_at,
        end_at=w.end_at,
        reason=w.reason,
        created_at=w.created_at,
        active=w.start_at <= now <= w.end_at,
        recurrence_rule=w.recurrence_rule,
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
        title=data.title,
        start_at=start,
        end_at=end,
        reason=data.reason,
        created_at=now,
        recurrence_rule=data.recurrence_rule or None,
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


# =========================================================
# INCIDENTS
# =========================================================
def _incident_to_public(i: IncidentORM) -> IncidentPublic:
    return IncidentPublic(
        id=i.id,
        service_id=i.service_id,
        title=i.title,
        status=i.status,
        created_at=i.created_at,
        resolved_at=i.resolved_at,
        updates=i.updates or [],
    )


@router.get("/{service_id}/incidents")
async def list_incidents(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    result = await db.execute(
        select(IncidentORM)
        .where(IncidentORM.service_id == service_id)
        .order_by(IncidentORM.created_at.desc())
    )
    return {"incidents": [_incident_to_public(i) for i in result.scalars().all()]}


@router.post("/{service_id}/incidents", status_code=status.HTTP_201_CREATED)
async def create_incident(
    service_id: int,
    data: IncidentCreate,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    await _find(db, service_id)
    now = datetime.now(timezone.utc)
    updates = []
    if data.message:
        updates.append({"message": data.message, "status": data.status,
                        "created_at": now.isoformat()})
    incident = IncidentORM(
        service_id=service_id,
        title=data.title,
        status=data.status,
        created_at=now,
        updates=updates,
    )
    db.add(incident)
    await db.commit()
    await db.refresh(incident)
    return _incident_to_public(incident)


@router.post("/{service_id}/incidents/{incident_id}/updates",
             status_code=status.HTTP_201_CREATED)
async def add_incident_update(
    service_id: int,
    incident_id: int,
    data: IncidentUpdateCreate,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(
        select(IncidentORM).where(
            IncidentORM.id == incident_id,
            IncidentORM.service_id == service_id,
        )
    )
    incident = result.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    now = datetime.now(timezone.utc)
    updates = list(incident.updates or [])
    if len(updates) >= 100:
        raise HTTPException(
            status_code=400,
            detail="Incident has reached the maximum of 100 updates",
        )
    updates.append({"message": data.message, "status": data.status,
                    "timestamp": now.isoformat()})
    incident.updates = updates
    incident.status = data.status
    if data.status == "RESOLVED":
        incident.resolved_at = now
    await db.commit()
    await db.refresh(incident)
    return _incident_to_public(incident)


@router.delete("/{service_id}/incidents/{incident_id}", status_code=204)
async def delete_incident(
    service_id: int,
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(
        select(IncidentORM).where(
            IncidentORM.id == incident_id,
            IncidentORM.service_id == service_id,
        )
    )
    incident = result.scalar_one_or_none()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    await db.delete(incident)
    await db.commit()



# =========================================================
# DATA EXPORT
# =========================================================
@router.get("/{service_id}/export")
async def export_service_data(
    service_id: int,
    fmt: str = Query("json", pattern="^(json|csv)$"),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    from fastapi.responses import StreamingResponse
    import csv, io

    await _find(db, service_id)
    result = await db.execute(
        select(CheckORM)
        .where(CheckORM.service_id == service_id)
        .order_by(CheckORM.timestamp.asc())
    )
    checks = result.scalars().all()
    rows = [{"timestamp": c.timestamp.isoformat(), "status": c.status,
             "latency": c.latency} for c in checks]

    if fmt == "csv":
        output = io.StringIO()
        writer = csv.DictWriter(output, fieldnames=["timestamp", "status", "latency"])
        writer.writeheader()
        writer.writerows(rows)
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=service_{service_id}.csv"},
        )
    return {"service_id": service_id, "checks": rows}


# =========================================================
# SCREENSHOT
# =========================================================
@router.get("/{service_id}/screenshot/latest")
async def get_latest_screenshot(
    service_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    """Return the most recent failure screenshot for a service as image/png."""
    from fastapi.responses import FileResponse
    from uptime_api.utils.screenshot import latest_screenshot_path

    await _find(db, service_id)
    path = latest_screenshot_path(service_id)
    if path is None:
        raise HTTPException(status_code=404, detail="No screenshot available")
    return FileResponse(path, media_type="image/png")

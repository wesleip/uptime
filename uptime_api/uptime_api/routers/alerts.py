from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db
from uptime_api.database.models import (
    AlertORM,
    AlertRuleORM,
    AlertSilenceORM,
    ServiceORM,
    UserORM,
)

router = APIRouter()


# ──────────────────────────────────────────────────────────────────
# Alert history
# ──────────────────────────────────────────────────────────────────

@router.get("/")
async def list_alerts(
    status: Optional[str] = Query(None),
    service_id: Optional[int] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    stmt = (
        select(AlertORM, ServiceORM.name)
        .join(ServiceORM, AlertORM.service_id == ServiceORM.id)
        .order_by(AlertORM.created_at.desc())
    )
    status_filter = status.upper() if status and status.upper() != "ALL" else None
    if status_filter:
        stmt = stmt.where(AlertORM.status == status_filter)
    if service_id:
        stmt = stmt.where(AlertORM.service_id == service_id)

    from sqlalchemy import func
    count_stmt = select(func.count()).select_from(AlertORM)
    if status_filter:
        count_stmt = count_stmt.where(AlertORM.status == status_filter)
    if service_id:
        count_stmt = count_stmt.where(AlertORM.service_id == service_id)
    total_result = await db.execute(count_stmt)
    total = total_result.scalar_one()

    stmt = stmt.offset(offset).limit(limit)
    result = await db.execute(stmt)
    alerts = [
        {
            "id": a.id,
            "service_id": a.service_id,
            "service_name": name,
            "type": a.type,
            "status": a.status,
            "created_at": a.created_at.isoformat(),
            "acknowledged_at": a.acknowledged_at.isoformat() if a.acknowledged_at else None,
            "acknowledged_by": a.acknowledged_by,
            "resolved_at": a.resolved_at.isoformat() if a.resolved_at else None,
        }
        for a, name in result.all()
    ]
    return {"alerts": alerts, "total": total}


@router.post("/{alert_id}/acknowledge")
async def acknowledge_alert(
    alert_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    alert = await db.get(AlertORM, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if alert.status == "RESOLVED":
        raise HTTPException(status_code=400, detail="Cannot acknowledge a resolved alert")
    alert.status = "ACKNOWLEDGED"
    alert.acknowledged_at = datetime.now(timezone.utc)
    alert.acknowledged_by = current_user.username
    await db.commit()
    await db.refresh(alert)
    return {
        "id": alert.id,
        "status": alert.status,
        "acknowledged_at": alert.acknowledged_at.isoformat(),
        "acknowledged_by": alert.acknowledged_by,
    }


@router.delete("/{alert_id}")
async def delete_alert(
    alert_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    alert = await db.get(AlertORM, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    await db.delete(alert)
    await db.commit()
    return {"ok": True}


# ──────────────────────────────────────────────────────────────────
# Alert rules
# ──────────────────────────────────────────────────────────────────

@router.get("/rules/")
async def list_alert_rules(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(AlertRuleORM).order_by(AlertRuleORM.id.asc()))
    rules = result.scalars().all()

    service_names: dict[int, str] = {}
    ids = [r.service_id for r in rules if r.service_id is not None]
    if ids:
        svc_rows = await db.execute(
            select(ServiceORM.id, ServiceORM.name).where(ServiceORM.id.in_(ids))
        )
        service_names = {row.id: row.name for row in svc_rows}

    return {
        "rules": [
            {
                "id": r.id,
                "service_id": r.service_id,
                "service_name": service_names.get(r.service_id) if r.service_id else None,
                "min_consecutive_failures": r.min_consecutive_failures,
                "min_recovery_checks": r.min_recovery_checks,
                "notify_down": r.notify_down,
                "notify_degraded": r.notify_degraded,
                "notify_recovery": r.notify_recovery,
                "enabled": r.enabled,
            }
            for r in rules
        ]
    }


@router.post("/rules/", status_code=201)
async def create_alert_rule(
    payload: dict,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    service_id = payload.get("service_id") or None
    if service_id:
        if not await db.get(ServiceORM, int(service_id)):
            raise HTTPException(status_code=404, detail="Service not found")

    rule = AlertRuleORM(
        service_id=int(service_id) if service_id else None,
        min_consecutive_failures=max(1, int(payload.get("min_consecutive_failures", 1))),
        min_recovery_checks=max(1, int(payload.get("min_recovery_checks", 1))),
        notify_down=bool(payload.get("notify_down", True)),
        notify_degraded=bool(payload.get("notify_degraded", False)),
        notify_recovery=bool(payload.get("notify_recovery", True)),
        enabled=bool(payload.get("enabled", True)),
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return {"id": rule.id}


@router.put("/rules/{rule_id}")
async def update_alert_rule(
    rule_id: int,
    payload: dict,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    rule = await db.get(AlertRuleORM, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    if "min_consecutive_failures" in payload:
        rule.min_consecutive_failures = max(1, int(payload["min_consecutive_failures"]))
    if "min_recovery_checks" in payload:
        rule.min_recovery_checks = max(1, int(payload["min_recovery_checks"]))
    if "notify_down" in payload:
        rule.notify_down = bool(payload["notify_down"])
    if "notify_degraded" in payload:
        rule.notify_degraded = bool(payload["notify_degraded"])
    if "notify_recovery" in payload:
        rule.notify_recovery = bool(payload["notify_recovery"])
    if "enabled" in payload:
        rule.enabled = bool(payload["enabled"])
    await db.commit()
    return {"ok": True}


@router.delete("/rules/{rule_id}")
async def delete_alert_rule(
    rule_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    rule = await db.get(AlertRuleORM, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    await db.delete(rule)
    await db.commit()
    return {"ok": True}


# ──────────────────────────────────────────────────────────────────
# Silences
# ──────────────────────────────────────────────────────────────────

@router.get("/silences/")
async def list_silences(
    active_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(
        select(AlertSilenceORM).order_by(AlertSilenceORM.created_at.desc())
    )
    silences = result.scalars().all()

    service_names: dict[int, str] = {}
    ids = [s.service_id for s in silences if s.service_id is not None]
    if ids:
        svc_rows = await db.execute(
            select(ServiceORM.id, ServiceORM.name).where(ServiceORM.id.in_(ids))
        )
        service_names = {row.id: row.name for row in svc_rows}

    # Load creator usernames
    creator_ids = [s.created_by_id for s in silences if s.created_by_id is not None]
    creator_names: dict[int, str] = {}
    if creator_ids:
        from uptime_api.database.models import UserORM as _UserORM
        user_rows = await db.execute(
            select(_UserORM.id, _UserORM.username).where(_UserORM.id.in_(creator_ids))
        )
        creator_names = {row.id: row.username for row in user_rows}

    now_utc = datetime.now(timezone.utc)
    items = []
    for s in silences:
        start = s.starts_at if s.starts_at.tzinfo else s.starts_at.replace(tzinfo=timezone.utc)
        end = None
        if s.ends_at:
            end = s.ends_at if s.ends_at.tzinfo else s.ends_at.replace(tzinfo=timezone.utc)
        is_active = start <= now_utc and (end is None or end > now_utc)
        if active_only and not is_active:
            continue
        items.append({
            "id": s.id,
            "service_id": s.service_id,
            "service_name": service_names.get(s.service_id) if s.service_id else None,
            "starts_at": s.starts_at.isoformat(),
            "ends_at": s.ends_at.isoformat() if s.ends_at else None,
            "reason": s.reason,
            "created_by": creator_names.get(s.created_by_id) if s.created_by_id else None,
            "created_at": s.created_at.isoformat(),
            "is_active": is_active,
        })
    return {"silences": items}


@router.post("/silences/", status_code=201)
async def create_silence(
    payload: dict,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    service_id = payload.get("service_id") or None
    if service_id:
        if not await db.get(ServiceORM, int(service_id)):
            raise HTTPException(status_code=404, detail="Service not found")

    starts_at_raw = payload.get("starts_at")
    starts_at = (
        datetime.fromisoformat(starts_at_raw) if starts_at_raw else datetime.now(timezone.utc)
    )
    ends_at = None
    if payload.get("ends_at"):
        ends_at = datetime.fromisoformat(payload["ends_at"])

    silence = AlertSilenceORM(
        service_id=int(service_id) if service_id else None,
        starts_at=starts_at,
        ends_at=ends_at,
        reason=payload.get("reason") or None,
        created_by_id=current_user.id,
        created_at=datetime.now(timezone.utc),
    )
    db.add(silence)
    await db.commit()
    await db.refresh(silence)
    return {"id": silence.id}


@router.delete("/silences/{silence_id}")
async def delete_silence(
    silence_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    silence = await db.get(AlertSilenceORM, silence_id)
    if not silence:
        raise HTTPException(status_code=404, detail="Silence not found")
    await db.delete(silence)
    await db.commit()
    return {"ok": True}

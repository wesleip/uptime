import csv
import io
import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db
from uptime_api.database.models import AuditLogORM, UserORM

router = APIRouter()

_ACTION_LABELS = {
    "CREATED":       "Created",
    "UPDATED":       "Updated",
    "DELETED":       "Deleted",
    "PAUSED":        "Paused",
    "RESUMED":       "Resumed",
    "BATCH_PAUSED":  "Batch paused",
    "BATCH_RESUMED": "Batch resumed",
    "BATCH_DELETED": "Batch deleted",
}


@router.get("/")
async def list_audit_log(
    action: Optional[str] = Query(None),
    user_id: Optional[int] = Query(None),
    entity_id: Optional[int] = Query(None),
    since: Optional[datetime] = Query(None),
    until: Optional[datetime] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    stmt = select(AuditLogORM).order_by(AuditLogORM.created_at.desc())

    if action:
        stmt = stmt.where(AuditLogORM.action == action.upper())
    if user_id:
        stmt = stmt.where(AuditLogORM.user_id == user_id)
    if entity_id:
        stmt = stmt.where(AuditLogORM.entity_id == entity_id)
    if since:
        stmt = stmt.where(AuditLogORM.created_at >= since)
    if until:
        stmt = stmt.where(AuditLogORM.created_at <= until)

    from sqlalchemy import func
    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = (await db.execute(count_stmt)).scalar_one()

    stmt = stmt.offset(offset).limit(limit)
    result = await db.execute(stmt)
    entries = result.scalars().all()

    return {
        "total": total,
        "entries": [
            {
                "id": e.id,
                "user_id": e.user_id,
                "username": e.username,
                "action": e.action,
                "action_label": _ACTION_LABELS.get(e.action, e.action),
                "entity_id": e.entity_id,
                "entity_name": e.entity_name,
                "changes": e.changes,
                "created_at": e.created_at.isoformat(),
            }
            for e in entries
        ],
    }


@router.get("/export")
async def export_audit_log(
    action: Optional[str] = Query(None),
    user_id: Optional[int] = Query(None),
    entity_id: Optional[int] = Query(None),
    since: Optional[datetime] = Query(None),
    until: Optional[datetime] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    stmt = select(AuditLogORM).order_by(AuditLogORM.created_at.desc())

    if action:
        stmt = stmt.where(AuditLogORM.action == action.upper())
    if user_id:
        stmt = stmt.where(AuditLogORM.user_id == user_id)
    if entity_id:
        stmt = stmt.where(AuditLogORM.entity_id == entity_id)
    if since:
        stmt = stmt.where(AuditLogORM.created_at >= since)
    if until:
        stmt = stmt.where(AuditLogORM.created_at <= until)

    result = await db.execute(stmt)
    entries = result.scalars().all()

    output = io.StringIO()
    writer = csv.DictWriter(
        output,
        fieldnames=["id", "created_at", "username", "action", "entity_id", "entity_name", "changes"],
    )
    writer.writeheader()
    for e in entries:
        writer.writerow({
            "id": e.id,
            "created_at": e.created_at.isoformat(),
            "username": e.username,
            "action": e.action,
            "entity_id": e.entity_id if e.entity_id is not None else "",
            "entity_name": e.entity_name or "",
            "changes": json.dumps(e.changes) if e.changes else "",
        })

    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=audit_log_{ts}.csv"},
    )


@router.get("/actors/")
async def list_actors(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    """Return distinct users who appear in the audit log."""
    result = await db.execute(
        select(AuditLogORM.user_id, AuditLogORM.username)
        .distinct(AuditLogORM.user_id)
        .order_by(AuditLogORM.username)
    )
    return {
        "actors": [
            {"user_id": row.user_id, "username": row.username}
            for row in result.all()
        ]
    }

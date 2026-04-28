from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db
from uptime_api.database.models import EventORM, ServiceORM, UserORM

router = APIRouter()

_NOTIFY_TYPES = {"DOWN", "DEGRADED", "UP", "PAUSED", "RESUMED", "MAINTENANCE"}


@router.get("/")
async def get_global_events(
    since: Optional[datetime] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    stmt = (
        select(EventORM, ServiceORM.name)
        .join(ServiceORM, EventORM.service_id == ServiceORM.id)
        .where(EventORM.type.in_(_NOTIFY_TYPES))
    )
    if since:
        stmt = stmt.where(EventORM.created_at > since)
    stmt = stmt.order_by(EventORM.created_at.asc()).limit(50)

    result = await db.execute(stmt)
    return {
        "events": [
            {
                "id": ev.id,
                "service_id": ev.service_id,
                "service_name": name,
                "type": ev.type,
                "created_at": ev.created_at.isoformat(),
            }
            for ev, name in result.all()
        ]
    }

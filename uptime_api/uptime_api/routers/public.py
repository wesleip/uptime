from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_db
from uptime_api.database.models import ServiceORM, StatusPageORM

router = APIRouter()


@router.get("/status/{slug}")
async def public_status_page(slug: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(StatusPageORM).where(StatusPageORM.slug == slug)
    )
    page = result.scalar_one_or_none()
    if not page:
        raise HTTPException(status_code=404, detail="Status page not found")

    service_ids = page.service_ids or []
    services_data = []
    if service_ids:
        svc_result = await db.execute(
            select(ServiceORM).where(ServiceORM.id.in_(service_ids))
        )
        for s in svc_result.scalars().all():
            ssl_days = None
            if s.ssl_expires_at:
                ssl_days = (s.ssl_expires_at.replace(tzinfo=timezone.utc)
                            - datetime.now(timezone.utc)).days

            domain_days = None
            if s.domain_expires_at:
                domain_days = (s.domain_expires_at.replace(tzinfo=timezone.utc)
                               - datetime.now(timezone.utc)).days

            services_data.append({
                "id": s.id,
                "name": s.name,
                "status": s.status,
                "latency": s.latency,
                "lastCheck": s.last_check.isoformat() if s.last_check else None,
                "ssl_days": ssl_days,
                "domain_days": domain_days,
            })

    return {
        "title": page.title,
        "description": page.description,
        "services": services_data,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

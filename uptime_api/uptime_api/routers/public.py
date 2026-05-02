from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_db
from uptime_api.database.models import CheckORM, IncidentORM, ServiceORM, StatusPageORM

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
    now_utc = datetime.now(timezone.utc)
    since = now_utc - timedelta(days=90)

    # 90-day date list oldest→newest as "YYYY-MM-DD" strings
    day_list = [
        (now_utc - timedelta(days=i)).strftime("%Y-%m-%d")
        for i in range(89, -1, -1)
    ]

    history_by_service: dict[int, dict[str, float | None]] = {}
    services_data: list[dict] = []

    if service_ids:
        # Per-service 90-day uptime (reuse same pattern as analytics /heatmap)
        hist_q = await db.execute(
            select(
                CheckORM.service_id,
                func.date(CheckORM.timestamp).label("day"),
                func.count(case((CheckORM.status == "UP", 1))).label("up_count"),
                func.count().label("total"),
            )
            .where(CheckORM.service_id.in_(service_ids))
            .where(CheckORM.timestamp >= since)
            .group_by(CheckORM.service_id, func.date(CheckORM.timestamp))
        )
        for row in hist_q.all():
            sid = row.service_id
            if sid not in history_by_service:
                history_by_service[sid] = {}
            history_by_service[sid][str(row.day)] = (
                round(row.up_count / row.total * 100, 1) if row.total > 0 else None
            )

        svc_result = await db.execute(
            select(ServiceORM).where(ServiceORM.id.in_(service_ids))
        )
        for s in svc_result.scalars().all():
            ssl_days = None
            if s.ssl_expires_at:
                ssl_days = (
                    s.ssl_expires_at.replace(tzinfo=timezone.utc) - now_utc
                ).days

            domain_days = None
            if s.domain_expires_at:
                domain_days = (
                    s.domain_expires_at.replace(tzinfo=timezone.utc) - now_utc
                ).days

            day_data = history_by_service.get(s.id, {})
            uptime_history = [day_data.get(d) for d in day_list]

            days_with_data = [v for v in uptime_history if v is not None]
            overall_uptime = (
                round(sum(days_with_data) / len(days_with_data), 2)
                if days_with_data
                else None
            )

            services_data.append({
                "id": s.id,
                "name": s.name,
                "url": s.url,
                "status": s.status,
                "latency": s.latency,
                "lastCheck": s.last_check.isoformat() if s.last_check else None,
                "ssl_days": ssl_days,
                "domain_days": domain_days,
                "tags": s.tags or [],
                "monitor_type": s.monitor_type,
                "uptime_history": uptime_history,
                "overall_uptime": overall_uptime,
            })

    # Active incidents for services on this page
    active_incidents: list[dict] = []
    if service_ids:
        svc_name_map = {s["id"]: s["name"] for s in services_data}
        inc_q = await db.execute(
            select(IncidentORM)
            .where(IncidentORM.service_id.in_(service_ids))
            .where(IncidentORM.resolved_at.is_(None))
            .order_by(IncidentORM.created_at.desc())
        )
        for inc in inc_q.scalars().all():
            active_incidents.append({
                "id": inc.id,
                "service_id": inc.service_id,
                "service_name": svc_name_map.get(inc.service_id, "Unknown"),
                "title": inc.title,
                "status": inc.status,
                "created_at": inc.created_at.isoformat(),
                "updates": inc.updates or [],
            })

    return {
        "title": page.title,
        "description": page.description,
        "services": services_data,
        "active_incidents": active_incidents,
        "generated_at": now_utc.isoformat(),
    }

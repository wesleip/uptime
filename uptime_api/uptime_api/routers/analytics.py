from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_db, require_admin
from uptime_api.database.models import (
    CheckORM,
    EventORM,
    ServiceORM,
    UserORM,
)

router = APIRouter()


@router.get("/")
async def get_analytics(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    services_result = await db.execute(select(ServiceORM))
    services = services_result.scalars().all()

    checks_result = await db.execute(select(CheckORM))
    checks = checks_result.scalars().all()

    events_result = await db.execute(select(EventORM))
    events = events_result.scalars().all()

    # ---- KPIs ----
    down_count = sum(1 for s in services if s.status == "DOWN")
    degraded_count = sum(1 for s in services if s.status == "DEGRADED")
    paused_count = sum(1 for s in services if s.paused)

    active_latencies = [
        s.latency for s in services if s.latency is not None and not s.paused
    ]
    avg_latency = (
        round(sum(active_latencies) / len(active_latencies), 1)
        if active_latencies
        else 0
    )

    non_paused = [s for s in services if not s.paused]
    if non_paused:
        uptimes = []
        for service in non_paused:
            svc_checks = [c for c in checks if c.service_id == service.id]
            if not svc_checks:
                uptimes.append(100.0)
            else:
                total_c = len(svc_checks)
                down_c = sum(1 for c in svc_checks if c.status == "DOWN")
                degraded_c = sum(
                    1 for c in svc_checks if c.status == "DEGRADED"
                )
                uptimes.append(
                    ((total_c - down_c - degraded_c) / total_c) * 100
                )
        overall_uptime = round(sum(uptimes) / len(uptimes), 2)
    else:
        overall_uptime = 100.0

    # ---- Latency over time (last 100 checks, bucketed by minute) ----
    sorted_checks = sorted(checks, key=lambda c: c.timestamp)[-100:]
    buckets: dict[str, list[float]] = defaultdict(list)
    for c in sorted_checks:
        if c.latency is not None:
            key = c.timestamp.strftime("%H:%M")
            buckets[key].append(c.latency)

    latency_over_time = [
        {"time": key, "latency": round(sum(vals) / len(vals), 1)}
        for key, vals in sorted(buckets.items())
    ]

    # ---- Incidents (status-change events, last 20) ----
    incident_types = {"DOWN", "DEGRADED", "UP"}
    name_map = {s.id: s.name for s in services}

    relevant = sorted(
        [e for e in events if e.type in incident_types],
        key=lambda e: e.created_at,
    )[-20:]

    def _fmt_time(value) -> str:
        if isinstance(value, datetime):
            return value.strftime("%H:%M")
        return str(value)[:5]

    incidents = [
        {
            "time": _fmt_time(e.created_at),
            "service_name": name_map.get(
                e.service_id, f"Service {e.service_id}"
            ),
            "type": e.type,
            "service_id": e.service_id,
        }
        for e in relevant
    ]

    # ---- Services table ----
    services_data = []
    for s in services:
        svc_checks = [c for c in checks if c.service_id == s.id]
        if not svc_checks:
            uptime_pct = 100.0
        else:
            total_c = len(svc_checks)
            down_c = sum(1 for c in svc_checks if c.status == "DOWN")
            degraded_c = sum(1 for c in svc_checks if c.status == "DEGRADED")
            uptime_pct = round(
                ((total_c - down_c - degraded_c) / total_c) * 100, 2
            )

        services_data.append(
            {
                "id": s.id,
                "name": s.name,
                "url": s.url,
                "status": s.status,
                "latency": s.latency,
                "uptime": uptime_pct,
            }
        )

    # ---- Health distribution ----
    up_count = sum(1 for s in services if s.status == "UP")
    health_distribution = [
        {"name": "Healthy", "value": up_count},
        {"name": "Degraded", "value": degraded_count},
        {"name": "Down", "value": down_count},
        {"name": "Paused", "value": paused_count},
    ]

    return {
        "kpis": {
            "uptime": overall_uptime,
            "down": down_count,
            "degraded": degraded_count,
            "paused": paused_count,
            "avg_latency": avg_latency,
        },
        "latency_over_time": latency_over_time,
        "incidents": incidents,
        "services": services_data,
        "health_distribution": health_distribution,
    }


@router.get("/heatmap")
async def get_heatmap(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=89)
    start_dt = datetime(start.year, start.month, start.day, tzinfo=timezone.utc)

    all_days = [(start + timedelta(days=i)).isoformat() for i in range(90)]

    svc_result = await db.execute(select(ServiceORM).order_by(ServiceORM.name))
    services = svc_result.scalars().all()

    agg_result = await db.execute(
        select(
            CheckORM.service_id,
            func.date(CheckORM.timestamp).label("day"),
            func.count().label("total"),
            func.count(case((CheckORM.status == "UP", 1))).label("up_count"),
        )
        .where(CheckORM.timestamp >= start_dt)
        .group_by(CheckORM.service_id, func.date(CheckORM.timestamp))
    )

    day_map: dict[int, dict[str, float]] = defaultdict(dict)
    for row in agg_result:
        pct = round((row.up_count / row.total) * 100, 1) if row.total else 100.0
        day_map[row.service_id][str(row.day)] = pct

    return {
        "days": all_days,
        "services": [
            {
                "id": s.id,
                "name": s.name,
                "uptimes": [day_map[s.id].get(d) for d in all_days],
            }
            for s in services
        ],
    }

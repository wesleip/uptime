import csv
import io
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db
from uptime_api.limiter import limiter
from uptime_api.database.models import (
    CheckORM,
    EventORM,
    ServiceORM,
    UserORM,
)

router = APIRouter()


@router.get("/")
@limiter.limit("60/minute")
async def get_analytics(
    request: Request,
    days: int = Query(30, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    since = datetime.now(timezone.utc) - timedelta(days=days)

    services_result = await db.execute(select(ServiceORM))
    services = services_result.scalars().all()

    checks_result = await db.execute(select(CheckORM).where(CheckORM.timestamp >= since))
    checks = checks_result.scalars().all()

    events_result = await db.execute(select(EventORM).where(EventORM.created_at >= since))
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

    # ---- Latency over time (bucketed by minute / hour / day depending on period) ----
    sorted_checks = sorted(checks, key=lambda c: c.timestamp)
    if days == 1:
        fmt = "%H:%M"
    elif days <= 7:
        fmt = "%m/%d %H:00"
    else:
        fmt = "%m/%d"
    buckets: dict[str, list[float]] = defaultdict(list)
    for c in sorted_checks:
        if c.latency is not None:
            key = c.timestamp.strftime(fmt)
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

        sla_met = (uptime_pct >= s.sla_target) if s.sla_target is not None else None
        services_data.append(
            {
                "id": s.id,
                "name": s.name,
                "url": s.url,
                "status": s.status,
                "latency": s.latency,
                "uptime": uptime_pct,
                "sla_target": s.sla_target,
                "sla_met": sla_met,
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


@router.get("/export")
@limiter.limit("30/minute")
async def export_analytics(
    request: Request,
    days: int = Query(30, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    since = datetime.now(timezone.utc) - timedelta(days=days)

    services_result = await db.execute(select(ServiceORM))
    services = services_result.scalars().all()

    checks_result = await db.execute(select(CheckORM).where(CheckORM.timestamp >= since))
    checks = checks_result.scalars().all()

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
                degraded_c = sum(1 for c in svc_checks if c.status == "DEGRADED")
                uptimes.append(((total_c - down_c - degraded_c) / total_c) * 100)
        overall_uptime = round(sum(uptimes) / len(uptimes), 2)
    else:
        overall_uptime = 100.0

    down_count = sum(1 for s in services if s.status == "DOWN")
    degraded_count = sum(1 for s in services if s.status == "DEGRADED")
    paused_count = sum(1 for s in services if s.paused)
    active_latencies = [s.latency for s in services if s.latency is not None and not s.paused]
    avg_latency = round(sum(active_latencies) / len(active_latencies), 1) if active_latencies else 0

    output = io.StringIO()
    writer = csv.writer(output)

    # KPI summary block
    writer.writerow(["# Analytics Report"])
    writer.writerow([f"# Period: last {days} day(s)"])
    writer.writerow([f"# Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')} UTC"])
    writer.writerow([])
    writer.writerow(["# KPIs"])
    writer.writerow(["overall_uptime_pct", "down", "degraded", "paused", "avg_latency_ms"])
    writer.writerow([overall_uptime, down_count, degraded_count, paused_count, avg_latency])
    writer.writerow([])

    # Services table
    writer.writerow(["# Services"])
    svc_writer = csv.DictWriter(
        output,
        fieldnames=["name", "url", "status", "latency_ms", "uptime_pct", "sla_target", "sla_met"],
    )
    svc_writer.writeheader()
    for s in services:
        svc_checks = [c for c in checks if c.service_id == s.id]
        if not svc_checks:
            uptime_pct = 100.0
        else:
            total_c = len(svc_checks)
            down_c = sum(1 for c in svc_checks if c.status == "DOWN")
            degraded_c = sum(1 for c in svc_checks if c.status == "DEGRADED")
            uptime_pct = round(((total_c - down_c - degraded_c) / total_c) * 100, 2)
        sla_met = (uptime_pct >= s.sla_target) if s.sla_target is not None else ""
        svc_writer.writerow({
            "name": s.name,
            "url": s.url,
            "status": s.status,
            "latency_ms": s.latency if s.latency is not None else "",
            "uptime_pct": uptime_pct,
            "sla_target": s.sla_target if s.sla_target is not None else "",
            "sla_met": sla_met,
        })

    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=analytics_{days}d_{ts}.csv"},
    )


@router.get("/heatmap")
@limiter.limit("60/minute")
async def get_heatmap(
    request: Request,
    days: int = Query(30, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=days - 1)
    start_dt = datetime(start.year, start.month, start.day, tzinfo=timezone.utc)

    all_days = [(start + timedelta(days=i)).isoformat() for i in range(days)]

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

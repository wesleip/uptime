from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_db
from uptime_api.database.models import CheckORM, ServiceORM

router = APIRouter()

_STATUS_VALUE = {
    "UP": 1.0,
    "DEGRADED": 0.5,
    "DOWN": 0.0,
    "MAINTENANCE": -1.0,
    "PAUSED": -2.0,
}


def _label(value: str) -> str:
    """Escape label value per Prometheus text format spec."""
    return value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


@router.get("/", response_class=PlainTextResponse, include_in_schema=True)
async def prometheus_metrics(db: AsyncSession = Depends(get_db)):
    """
    Prometheus-compatible metrics endpoint.
    Returns text/plain in Prometheus exposition format (version 0.0.4).
    """
    services_q = await db.execute(select(ServiceORM))
    services = services_q.scalars().all()

    # Total checks per service
    counts_q = await db.execute(
        select(CheckORM.service_id, func.count().label("total"))
        .group_by(CheckORM.service_id)
    )
    check_counts: dict[int, int] = {row.service_id: row.total for row in counts_q}

    lines: list[str] = []

    # ── uptime_service_status ────────────────────────────────────────────────
    lines += [
        "# HELP uptime_service_status Current service status"
        " (1=UP, 0.5=DEGRADED, 0=DOWN, -1=MAINTENANCE, -2=PAUSED)",
        "# TYPE uptime_service_status gauge",
    ]
    for s in services:
        val = _STATUS_VALUE.get(s.status or "DOWN", 0.0)
        lines.append(
            f'uptime_service_status{{service="{_label(s.name)}",id="{s.id}",'
            f'url="{_label(s.url)}"}} {val}'
        )

    # ── uptime_service_latency_ms ────────────────────────────────────────────
    lines += [
        "",
        "# HELP uptime_service_latency_ms Latest check latency in milliseconds",
        "# TYPE uptime_service_latency_ms gauge",
    ]
    for s in services:
        latency = s.latency if s.latency is not None else 0.0
        lines.append(
            f'uptime_service_latency_ms{{service="{_label(s.name)}",id="{s.id}",'
            f'url="{_label(s.url)}"}} {latency:.3f}'
        )

    # ── uptime_checks_total ──────────────────────────────────────────────────
    lines += [
        "",
        "# HELP uptime_checks_total Total number of checks recorded for the service",
        "# TYPE uptime_checks_total counter",
    ]
    for s in services:
        total = check_counts.get(s.id, 0)
        lines.append(
            f'uptime_checks_total{{service="{_label(s.name)}",id="{s.id}"}} {total}'
        )

    # ── uptime_service_paused ────────────────────────────────────────────────
    lines += [
        "",
        "# HELP uptime_service_paused Whether the service is paused (1=paused, 0=active)",
        "# TYPE uptime_service_paused gauge",
    ]
    for s in services:
        lines.append(
            f'uptime_service_paused{{service="{_label(s.name)}",id="{s.id}"}} '
            f'{1 if s.paused else 0}'
        )

    lines.append("")  # trailing newline required by spec
    return PlainTextResponse(
        content="\n".join(lines),
        media_type="text/plain; version=0.0.4; charset=utf-8",
    )

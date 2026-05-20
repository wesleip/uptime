from datetime import datetime, timedelta, timezone
from html import escape

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_db
from uptime_api.database.models import (
    CheckORM,
    EventORM,
    IncidentORM,
    MaintenanceWindowORM,
    ServiceORM,
    StatusPageORM,
)

router = APIRouter()

# ── Badge helpers ─────────────────────────────────────────────────────────────

_BADGE_COLORS = {
    "UP":          "#22c55e",
    "DOWN":        "#ef4444",
    "DEGRADED":    "#f59e0b",
    "PAUSED":      "#9ca3af",
    "MAINTENANCE": "#60a5fa",
}

_BADGE_LABELS = {
    "UP":          "operational",
    "DOWN":        "outage",
    "DEGRADED":    "degraded",
    "PAUSED":      "paused",
    "MAINTENANCE": "maintenance",
}


def _badge_svg(name: str, status: str) -> str:
    display = name[:22] + ("…" if len(name) > 22 else "")
    label   = _BADGE_LABELS.get(status, status.lower())
    color   = _BADGE_COLORS.get(status, "#9ca3af")

    # Approximate Verdana 11 px: ~6.5 px/char + padding
    lw = max(60, int(len(display) * 6.5 + 20))
    rw = max(72, int(len(label)   * 6.5 + 26))
    tw = lw + rw
    lx = lw // 2
    rx = lw + rw // 2

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{tw}" height="20">'
        f'<clipPath id="r"><rect width="{tw}" height="20" rx="4"/></clipPath>'
        f'<g clip-path="url(#r)">'
        f'<rect width="{lw}" height="20" fill="#374151"/>'
        f'<rect x="{lw}" width="{rw}" height="20" fill="{color}"/>'
        f'</g>'
        f'<g fill="#fff" text-anchor="middle"'
        f' font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">'
        f'<text x="{lx}" y="14.5" fill="#000" fill-opacity=".25">{display}</text>'
        f'<text x="{lx}" y="13.5">{display}</text>'
        f'<text x="{rx}" y="14.5" fill="#000" fill-opacity=".25">{label}</text>'
        f'<text x="{rx}" y="13.5">{label}</text>'
        f'</g>'
        f'</svg>'
    )


# ── Badge endpoint ────────────────────────────────────────────────────────────

@router.get("/badge/{service_id}")
async def service_badge(service_id: int, db: AsyncSession = Depends(get_db)):
    row = (await db.execute(
        select(ServiceORM.name, ServiceORM.status).where(ServiceORM.id == service_id)
    )).first()

    svg = _badge_svg(row.name, row.status) if row else _badge_svg("unknown", "DOWN")

    return Response(
        content=svg,
        media_type="image/svg+xml",
        headers={"Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache"},
    )


# ── Public status page ────────────────────────────────────────────────────────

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
    since   = now_utc - timedelta(days=90)

    day_list = [
        (now_utc - timedelta(days=i)).strftime("%Y-%m-%d")
        for i in range(89, -1, -1)
    ]

    history_by_service: dict[int, dict[str, float | None]] = {}
    services_data: list[dict] = []

    if service_ids:
        # 90-day per-service uptime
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
                ssl_days = (s.ssl_expires_at.replace(tzinfo=timezone.utc) - now_utc).days

            domain_days = None
            if s.domain_expires_at:
                domain_days = (s.domain_expires_at.replace(tzinfo=timezone.utc) - now_utc).days

            day_data = history_by_service.get(s.id, {})
            uptime_history = [day_data.get(d) for d in day_list]

            days_with_data = [v for v in uptime_history if v is not None]
            overall_uptime = (
                round(sum(days_with_data) / len(days_with_data), 2)
                if days_with_data else None
            )

            services_data.append({
                "id":             s.id,
                "name":           s.name,
                "url":            s.url,
                "status":         s.status,
                "latency":        s.latency,
                "lastCheck":      s.last_check.isoformat() if s.last_check else None,
                "ssl_days":       ssl_days,
                "domain_days":    domain_days,
                "tags":           s.tags or [],
                "monitor_type":   s.monitor_type,
                "uptime_history": uptime_history,
                "overall_uptime": overall_uptime,
            })

    svc_name_map = {s["id"]: s["name"] for s in services_data}

    # Active incidents (unresolved)
    active_incidents: list[dict] = []
    if service_ids:
        inc_q = await db.execute(
            select(IncidentORM)
            .where(IncidentORM.service_id.in_(service_ids))
            .where(IncidentORM.resolved_at.is_(None))
            .order_by(IncidentORM.created_at.desc())
        )
        for inc in inc_q.scalars().all():
            active_incidents.append({
                "id":           inc.id,
                "service_id":   inc.service_id,
                "service_name": svc_name_map.get(inc.service_id, "Unknown"),
                "title":        inc.title,
                "status":       inc.status,
                "created_at":   inc.created_at.isoformat(),
                "updates":      inc.updates or [],
            })

    # Past incidents (resolved in last 90 days)
    past_incidents: list[dict] = []
    if service_ids:
        past_q = await db.execute(
            select(IncidentORM)
            .where(IncidentORM.service_id.in_(service_ids))
            .where(IncidentORM.resolved_at.isnot(None))
            .where(IncidentORM.resolved_at >= since)
            .order_by(IncidentORM.resolved_at.desc())
            .limit(100)
        )
        for inc in past_q.scalars().all():
            resolved = inc.resolved_at
            if resolved and not resolved.tzinfo:
                resolved = resolved.replace(tzinfo=timezone.utc)
            created = inc.created_at
            if created and not created.tzinfo:
                created = created.replace(tzinfo=timezone.utc)
            duration_min = (
                int((resolved - created).total_seconds() / 60)
                if resolved and created else None
            )
            past_incidents.append({
                "id":           inc.id,
                "service_id":   inc.service_id,
                "service_name": svc_name_map.get(inc.service_id, "Unknown"),
                "title":        inc.title,
                "created_at":   inc.created_at.isoformat(),
                "resolved_at":  inc.resolved_at.isoformat(),
                "duration_min": duration_min,
                "updates":      inc.updates or [],
            })

    # Scheduled maintenance (windows that haven't ended yet)
    scheduled_maintenance: list[dict] = []
    past_maintenance: list[dict] = []
    since_14 = now_utc - timedelta(days=14)

    if service_ids:
        maint_q = await db.execute(
            select(MaintenanceWindowORM)
            .where(MaintenanceWindowORM.service_id.in_(service_ids))
            .where(MaintenanceWindowORM.end_at > now_utc)
            .order_by(MaintenanceWindowORM.start_at)
        )
        for w in maint_q.scalars().all():
            start = w.start_at if w.start_at.tzinfo else w.start_at.replace(tzinfo=timezone.utc)
            end   = w.end_at   if w.end_at.tzinfo   else w.end_at.replace(tzinfo=timezone.utc)
            scheduled_maintenance.append({
                "id":           w.id,
                "service_id":   w.service_id,
                "service_name": svc_name_map.get(w.service_id, "Unknown"),
                "title":        w.title or "Scheduled Maintenance",
                "start_at":     start.isoformat(),
                "end_at":       end.isoformat(),
                "reason":       w.reason or "",
                "active":       start <= now_utc <= end,
            })

        past_maint_q = await db.execute(
            select(MaintenanceWindowORM)
            .where(MaintenanceWindowORM.service_id.in_(service_ids))
            .where(MaintenanceWindowORM.end_at <= now_utc)
            .where(MaintenanceWindowORM.end_at >= since_14)
            .order_by(MaintenanceWindowORM.end_at.desc())
        )
        for w in past_maint_q.scalars().all():
            start = w.start_at if w.start_at.tzinfo else w.start_at.replace(tzinfo=timezone.utc)
            end   = w.end_at   if w.end_at.tzinfo   else w.end_at.replace(tzinfo=timezone.utc)
            duration_min = int((end - start).total_seconds() / 60)
            past_maintenance.append({
                "id":           w.id,
                "service_id":   w.service_id,
                "service_name": svc_name_map.get(w.service_id, "Unknown"),
                "title":        w.title or "Scheduled Maintenance",
                "start_at":     start.isoformat(),
                "end_at":       end.isoformat(),
                "reason":       w.reason or "",
                "duration_min": duration_min,
            })

    return {
        "title":                 page.title,
        "description":           page.description,
        "logo_url":              page.logo_url,
        "primary_color":         page.primary_color,
        "services":              services_data,
        "active_incidents":      active_incidents,
        "past_incidents":        past_incidents,
        "scheduled_maintenance": scheduled_maintenance,
        "past_maintenance":      past_maintenance,
        "generated_at":          now_utc.isoformat(),
    }


# ── Atom feed ─────────────────────────────────────────────────────────────────

def _atom_ts(dt: datetime) -> str:
    if not dt.tzinfo:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


@router.get("/status/{slug}/feed.xml")
async def status_feed(slug: str, request: Request, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(StatusPageORM).where(StatusPageORM.slug == slug))
    page = result.scalar_one_or_none()
    if not page:
        raise HTTPException(status_code=404, detail="Status page not found")

    service_ids = page.service_ids or []
    now_utc = datetime.now(timezone.utc)
    since = now_utc - timedelta(days=30)

    # Service name lookup
    svc_names: dict[int, str] = {}
    if service_ids:
        svc_result = await db.execute(
            select(ServiceORM.id, ServiceORM.name).where(ServiceORM.id.in_(service_ids))
        )
        svc_names = {row.id: row.name for row in svc_result.all()}

    # Recent status-change events (DOWN / DEGRADED / UP) — last 30 days
    entries: list[dict] = []
    if service_ids:
        ev_result = await db.execute(
            select(EventORM)
            .where(EventORM.service_id.in_(service_ids))
            .where(EventORM.type.in_(["DOWN", "DEGRADED", "UP"]))
            .where(EventORM.created_at >= since)
            .order_by(EventORM.created_at.desc())
            .limit(50)
        )
        for ev in ev_result.scalars().all():
            svc_name = svc_names.get(ev.service_id, f"Service {ev.service_id}")
            if ev.type == "DOWN":
                title = f"Outage: {svc_name}"
                summary = f"{svc_name} is DOWN."
            elif ev.type == "DEGRADED":
                title = f"Degraded: {svc_name}"
                summary = f"{svc_name} is experiencing degraded performance."
            else:
                title = f"Recovered: {svc_name}"
                summary = f"{svc_name} is back UP."
            entries.append({
                "id": f"urn:event:{ev.id}",
                "title": title,
                "summary": summary,
                "updated": _atom_ts(ev.created_at),
            })

    # Also include active incidents as entries
    if service_ids:
        inc_result = await db.execute(
            select(IncidentORM)
            .where(IncidentORM.service_id.in_(service_ids))
            .where(IncidentORM.created_at >= since)
            .order_by(IncidentORM.created_at.desc())
            .limit(20)
        )
        for inc in inc_result.scalars().all():
            svc_name = svc_names.get(inc.service_id, f"Service {inc.service_id}")
            resolved = " (resolved)" if inc.resolved_at else ""
            entries.append({
                "id": f"urn:incident:{inc.id}",
                "title": f"Incident: {inc.title}{resolved}",
                "summary": f"{svc_name} — {inc.status}" + (f". {inc.updates[-1]['message']}" if inc.updates else ""),
                "updated": _atom_ts(inc.resolved_at or inc.created_at),
            })

    # Sort all entries by updated desc, keep top 50
    entries.sort(key=lambda e: e["updated"], reverse=True)
    entries = entries[:50]

    feed_updated = entries[0]["updated"] if entries else _atom_ts(now_utc)

    base = str(request.base_url).rstrip("/")
    feed_url = f"{base}/api/v1/public/status/{slug}/feed.xml"
    page_url = f"{base}/status/{slug}"

    def xe(s: str) -> str:
        return escape(s, quote=True)

    items_xml = "\n".join(
        f"  <entry>\n"
        f"    <id>{xe(e['id'])}</id>\n"
        f"    <title>{xe(e['title'])}</title>\n"
        f"    <updated>{e['updated']}</updated>\n"
        f"    <summary>{xe(e['summary'])}</summary>\n"
        f"  </entry>"
        for e in entries
    )

    atom = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<feed xmlns="http://www.w3.org/2005/Atom">\n'
        f"  <title>{xe(page.title)} Status</title>\n"
        f"  <subtitle>{xe(page.description or '')}</subtitle>\n"
        f'  <link href="{xe(page_url)}" rel="alternate"/>\n'
        f'  <link href="{xe(feed_url)}" rel="self"/>\n'
        f"  <id>{xe(feed_url)}</id>\n"
        f"  <updated>{feed_updated}</updated>\n"
        f"{items_xml}\n"
        "</feed>"
    )

    return Response(
        content=atom,
        media_type="application/atom+xml; charset=utf-8",
        headers={"Cache-Control": "public, max-age=60"},
    )

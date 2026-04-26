import asyncio
from datetime import datetime, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.database.models import EventORM, SettingsORM


async def create_event(
    session: AsyncSession,
    service_id: int,
    type: str,
    metadata: dict = None,
) -> EventORM:
    event = EventORM(
        service_id=service_id,
        type=type,
        created_at=datetime.now(timezone.utc),
        event_metadata=metadata,
    )
    session.add(event)
    # caller commits

    # Fire webhook if configured (don't await — fire and forget)
    g_result = await session.execute(
        select(SettingsORM).where(SettingsORM.id == 1)
    )
    settings = g_result.scalar_one_or_none()
    if settings and settings.webhook_url:
        _maybe_notify(
            settings,
            {
                "service_id": service_id,
                "type": type,
                "created_at": datetime.now(timezone.utc),
                "metadata": metadata or {},
            },
        )

    return event


# =========================================================
# WEBHOOK NOTIFICATION (fire-and-forget)
# =========================================================
def _maybe_notify(settings, event: dict):
    type_ = event["type"]
    if type_ == "DOWN" and not settings.notify_down:
        return
    if type_ == "DEGRADED" and not settings.notify_degraded:
        return
    if type_ == "UP" and not settings.notify_recovery:
        return
    if type_ not in {"DOWN", "DEGRADED", "UP"}:
        return

    try:
        loop = asyncio.get_running_loop()
        loop.create_task(_send_webhook(settings.webhook_url, event))
    except RuntimeError:
        pass


async def _send_webhook(url: str, event: dict):
    payload = {
        "service_id": event["service_id"],
        "type": event["type"],
        "created_at": event["created_at"].isoformat()
        if isinstance(event["created_at"], datetime)
        else event["created_at"],
        "metadata": event["metadata"],
    }
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            await client.post(url, json=payload)
    except Exception:
        pass

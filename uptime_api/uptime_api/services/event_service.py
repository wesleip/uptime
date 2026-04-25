import asyncio
from datetime import datetime

import httpx

from uptime_api.db import db


def create_event(service_id: int, type: str, metadata: dict = None):
    event = {
        "id": db.events_id,
        "service_id": service_id,
        "type": type,
        "created_at": datetime.utcnow(),
        "metadata": metadata or {},
    }

    db.events.append(event)
    db.events_id += 1

    _maybe_notify(event)

    return event


# =========================================================
# WEBHOOK NOTIFICATION (fire-and-forget)
# =========================================================
def _maybe_notify(event: dict):
    s = db.settings
    if not s.webhook_url:
        return

    type_ = event["type"]
    if type_ == "DOWN" and not s.notify_down:
        return
    if type_ == "DEGRADED" and not s.notify_degraded:
        return
    if type_ == "UP" and not s.notify_recovery:
        return
    if type_ not in {"DOWN", "DEGRADED", "UP"}:
        return

    try:
        loop = asyncio.get_running_loop()
        loop.create_task(_send_webhook(s.webhook_url, event))
    except RuntimeError:
        pass


async def _send_webhook(url: str, event: dict):
    payload = {
        "id": event["id"],
        "service_id": event["service_id"],
        "type": event["type"],
        "created_at": event["created_at"].isoformat(),
        "metadata": event["metadata"],
    }
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            await client.post(url, json=payload)
    except Exception:
        pass

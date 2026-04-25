from fastapi import APIRouter, status
from pydantic import BaseModel, model_validator

from uptime_api.db import db

router = APIRouter()


class SettingsPayload(BaseModel):
    check_interval: int
    timeout: int
    max_retries: int
    up_latency: int
    degraded_latency: int
    webhook_url: str
    notify_down: bool
    notify_degraded: bool
    notify_recovery: bool

    @model_validator(mode="after")
    def validate_latency_order(self):
        if self.degraded_latency <= self.up_latency:
            raise ValueError("degraded_latency must be greater than up_latency")
        return self


@router.get("/")
async def get_settings():
    s = db.settings
    return {
        "check_interval": s.check_interval,
        "timeout": s.timeout,
        "max_retries": s.max_retries,
        "up_latency": s.up_latency,
        "degraded_latency": s.degraded_latency,
        "webhook_url": s.webhook_url,
        "notify_down": s.notify_down,
        "notify_degraded": s.notify_degraded,
        "notify_recovery": s.notify_recovery,
    }


@router.put("/")
async def update_settings(payload: SettingsPayload):
    s = db.settings
    s.check_interval = payload.check_interval
    s.timeout = payload.timeout
    s.max_retries = payload.max_retries
    s.up_latency = payload.up_latency
    s.degraded_latency = payload.degraded_latency
    s.webhook_url = payload.webhook_url
    s.notify_down = payload.notify_down
    s.notify_degraded = payload.notify_degraded
    s.notify_recovery = payload.notify_recovery
    return {"message": "Settings updated"}


@router.delete("/history", status_code=status.HTTP_204_NO_CONTENT)
async def clear_history():
    db.checks.clear()
    db.events.clear()
    db.events_id = 1

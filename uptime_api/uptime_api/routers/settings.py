import json

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator, model_validator
from sqlalchemy import delete, select, update as sql_update
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import (
    get_current_user,
    get_db,
    require_admin,
)
from uptime_api.database.models import (
    CheckORM,
    EventORM,
    ServiceORM,
    SettingsORM,
    UserORM,
)
from uptime_api.utils.ssrf import validate_webhook_url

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
    slack_webhook_url: str = ""
    discord_webhook_url: str = ""
    teams_webhook_url: str = ""
    check_retention_days: int = 90
    webhook_template: str = ""
    enable_anomaly_detection: bool = False
    global_blackout: bool = False
    notify_email: str = ""
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    pagerduty_key: str = ""
    opsgenie_key: str = ""
    weekly_report_enabled: bool = False
    screenshot_on_failure: bool = False

    @field_validator("webhook_url", "slack_webhook_url", "discord_webhook_url", "teams_webhook_url", mode="before")
    @classmethod
    def _validate_webhook_urls(cls, v):
        if not v:
            return v
        return validate_webhook_url(v)

    @field_validator("webhook_template", mode="before")
    @classmethod
    def _validate_webhook_template(cls, v):
        if not v or not v.strip():
            return v
        # Substitute all known placeholders with safe dummy values and
        # verify the result parses as valid JSON.
        _DUMMY = {
            "service_id": "1",
            "url": "https://example.com",
            "status": "DOWN",
            "previous_status": "UP",
            "timestamp": "2026-01-01T00:00:00+00:00",
        }
        rendered = v
        for key, dummy in _DUMMY.items():
            rendered = rendered.replace("{{" + key + "}}", dummy)
        try:
            json.loads(rendered)
        except json.JSONDecodeError as exc:
            raise ValueError(
                f"webhook_template is not valid JSON after placeholder substitution: {exc}"
            )
        return v

    @model_validator(mode="after")
    def validate_latency_order(self):
        if self.degraded_latency <= self.up_latency:
            raise ValueError("degraded_latency must be greater than up_latency")
        return self


@router.get("/")
async def get_settings(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(SettingsORM).where(SettingsORM.id == 1))
    s = result.scalar_one_or_none()
    if s is None:
        raise HTTPException(status_code=500, detail="Settings not initialized")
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
        "slack_webhook_url": s.slack_webhook_url or "",
        "discord_webhook_url": s.discord_webhook_url or "",
        "teams_webhook_url": s.teams_webhook_url or "",
        "check_retention_days": s.check_retention_days if s.check_retention_days is not None else 90,
        "webhook_template": s.webhook_template or "",
        "enable_anomaly_detection": bool(s.enable_anomaly_detection),
        "global_blackout": bool(s.global_blackout),
        "notify_email": s.notify_email or "",
        "telegram_bot_token": s.telegram_bot_token or "",
        "telegram_chat_id": s.telegram_chat_id or "",
        "pagerduty_key": s.pagerduty_key or "",
        "opsgenie_key": s.opsgenie_key or "",
        "weekly_report_enabled": bool(s.weekly_report_enabled),
        "screenshot_on_failure": bool(s.screenshot_on_failure),
    }


@router.put("/")
async def update_settings(
    payload: SettingsPayload,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    result = await db.execute(select(SettingsORM).where(SettingsORM.id == 1))
    s = result.scalar_one_or_none()
    if s is None:
        s = SettingsORM(id=1)
        db.add(s)

    s.check_interval = payload.check_interval
    s.timeout = payload.timeout
    s.max_retries = payload.max_retries
    s.up_latency = payload.up_latency
    s.degraded_latency = payload.degraded_latency
    s.webhook_url = payload.webhook_url
    s.notify_down = payload.notify_down
    s.notify_degraded = payload.notify_degraded
    s.notify_recovery = payload.notify_recovery
    s.slack_webhook_url = payload.slack_webhook_url
    s.discord_webhook_url = payload.discord_webhook_url
    s.teams_webhook_url = payload.teams_webhook_url
    s.check_retention_days = payload.check_retention_days
    s.webhook_template = payload.webhook_template or None
    s.enable_anomaly_detection = payload.enable_anomaly_detection
    s.global_blackout = payload.global_blackout
    s.notify_email = payload.notify_email or None
    s.telegram_bot_token = payload.telegram_bot_token
    s.telegram_chat_id = payload.telegram_chat_id
    s.pagerduty_key = payload.pagerduty_key
    s.opsgenie_key = payload.opsgenie_key
    s.weekly_report_enabled = payload.weekly_report_enabled
    s.screenshot_on_failure = payload.screenshot_on_failure
    await db.commit()
    return {"message": "Settings updated"}


@router.delete("/history", status_code=status.HTTP_204_NO_CONTENT)
async def clear_history(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    await db.execute(delete(CheckORM))
    await db.execute(delete(EventORM))
    await db.commit()


@router.get("/service-overrides")
async def get_service_overrides(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    """Count services that have per-service timing overrides."""
    result = await db.execute(
        select(ServiceORM).where(
            ServiceORM.check_interval.isnot(None)
            | ServiceORM.timeout.isnot(None)
            | ServiceORM.max_retries.isnot(None)
            | ServiceORM.up_latency.isnot(None)
            | ServiceORM.degraded_latency.isnot(None)
        )
    )
    return {"count": len(result.scalars().all())}


@router.delete("/service-overrides", status_code=status.HTTP_200_OK)
async def clear_service_overrides(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    """Remove all per-service timing overrides so global settings apply."""
    await db.execute(
        sql_update(ServiceORM).values(
            check_interval=None,
            timeout=None,
            max_retries=None,
            up_latency=None,
            degraded_latency=None,
        )
    )
    await db.commit()
    return {"message": "Per-service timing overrides cleared"}

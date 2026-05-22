from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_db, require_admin
from uptime_api.database.models import EscalationPolicyORM, ServiceORM, UserORM

router = APIRouter()

VALID_CHANNELS = {"slack", "discord", "teams", "telegram", "email", "webhook"}


class EscalationStepIn(BaseModel):
    step_order: int
    delay_minutes: int
    channel: str
    target: str = ""

    @field_validator("channel")
    @classmethod
    def _channel_valid(cls, v: str) -> str:
        if v not in VALID_CHANNELS:
            raise ValueError(f"channel must be one of: {', '.join(sorted(VALID_CHANNELS))}")
        return v

    @field_validator("delay_minutes")
    @classmethod
    def _delay_positive(cls, v: int) -> int:
        if v < 1:
            raise ValueError("delay_minutes must be at least 1")
        return v


class EscalationPolicyIn(BaseModel):
    name: str
    service_id: Optional[int] = None
    enabled: bool = True
    steps: List[EscalationStepIn] = []


def _policy_to_dict(p: EscalationPolicyORM) -> dict:
    return {
        "id": p.id,
        "name": p.name,
        "service_id": p.service_id,
        "enabled": p.enabled,
        "steps": sorted(p.steps or [], key=lambda s: s["step_order"]),
    }


@router.get("/")
async def list_policies(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    result = await db.execute(select(EscalationPolicyORM).order_by(EscalationPolicyORM.id))
    policies = result.scalars().all()
    return [_policy_to_dict(p) for p in policies]


@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_policy(
    payload: EscalationPolicyIn,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    if payload.service_id is not None:
        svc = await db.get(ServiceORM, payload.service_id)
        if svc is None:
            raise HTTPException(status_code=404, detail="Service not found")

    policy = EscalationPolicyORM(
        name=payload.name,
        service_id=payload.service_id,
        enabled=payload.enabled,
        steps=[s.model_dump() for s in payload.steps],
    )
    db.add(policy)
    await db.commit()
    await db.refresh(policy)
    return _policy_to_dict(policy)


@router.get("/{policy_id}")
async def get_policy(
    policy_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    policy = await db.get(EscalationPolicyORM, policy_id)
    if policy is None:
        raise HTTPException(status_code=404, detail="Policy not found")
    return _policy_to_dict(policy)


@router.put("/{policy_id}")
async def update_policy(
    policy_id: int,
    payload: EscalationPolicyIn,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    policy = await db.get(EscalationPolicyORM, policy_id)
    if policy is None:
        raise HTTPException(status_code=404, detail="Policy not found")

    if payload.service_id is not None:
        svc = await db.get(ServiceORM, payload.service_id)
        if svc is None:
            raise HTTPException(status_code=404, detail="Service not found")

    policy.name = payload.name
    policy.service_id = payload.service_id
    policy.enabled = payload.enabled
    policy.steps = [s.model_dump() for s in payload.steps]
    await db.commit()
    await db.refresh(policy)
    return _policy_to_dict(policy)


@router.delete("/{policy_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_policy(
    policy_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    policy = await db.get(EscalationPolicyORM, policy_id)
    if policy is None:
        raise HTTPException(status_code=404, detail="Policy not found")
    await db.delete(policy)
    await db.commit()

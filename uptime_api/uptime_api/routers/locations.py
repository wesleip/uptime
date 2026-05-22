"""
Locations router — manages check worker registrations and accepts
check results from remote agents.

Authentication for agent workers uses a per-location bearer token
(prefix `uloc_`). The raw token is shown once at creation; only its
SHA-256 hash is stored.
"""
import hashlib
import os
import secrets
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db, require_admin
from uptime_api.database.models import (
    CheckLocationORM,
    CheckORM,
    ServiceORM,
    UserORM,
)

router = APIRouter()


# ─── helpers ──────────────────────────────────────────────────────────────────

def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def _generate_token() -> str:
    return "uloc_" + secrets.token_urlsafe(32)


async def _get_location_by_token(
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
) -> CheckLocationORM:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token")
    raw = authorization[7:]
    token_hash = _hash_token(raw)
    result = await db.execute(
        select(CheckLocationORM).where(CheckLocationORM.token_hash == token_hash)
    )
    loc = result.scalar_one_or_none()
    if loc is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid location token")
    return loc


# ─── schemas ──────────────────────────────────────────────────────────────────

class LocationCreate(BaseModel):
    name: str
    region: Optional[str] = None


class LocationResponse(BaseModel):
    id: int
    name: str
    region: Optional[str]
    last_seen_at: Optional[datetime]


class CheckResultPayload(BaseModel):
    service_id: int
    status: str
    latency: Optional[float] = None


# ─── admin CRUD ───────────────────────────────────────────────────────────────

@router.get("/", response_model=list[LocationResponse])
async def list_locations(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    result = await db.execute(select(CheckLocationORM).order_by(CheckLocationORM.id))
    return [
        LocationResponse(
            id=loc.id,
            name=loc.name,
            region=loc.region,
            last_seen_at=loc.last_seen_at,
        )
        for loc in result.scalars().all()
    ]


@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_location(
    payload: LocationCreate,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    if not payload.name.strip():
        raise HTTPException(status_code=422, detail="Name cannot be empty")

    raw_token = _generate_token()
    loc = CheckLocationORM(
        name=payload.name.strip(),
        region=payload.region,
        token_hash=_hash_token(raw_token),
    )
    db.add(loc)
    await db.commit()
    await db.refresh(loc)

    return {
        "id": loc.id,
        "name": loc.name,
        "region": loc.region,
        "token": raw_token,  # shown once
    }


@router.delete("/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_location(
    location_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    result = await db.execute(
        select(CheckLocationORM).where(CheckLocationORM.id == location_id)
    )
    loc = result.scalar_one_or_none()
    if loc is None:
        raise HTTPException(status_code=404, detail="Location not found")
    await db.delete(loc)
    await db.commit()


# ─── worker endpoint ──────────────────────────────────────────────────────────

@router.post("/check-result", status_code=status.HTTP_200_OK)
async def post_check_result(
    payload: CheckResultPayload,
    db: AsyncSession = Depends(get_db),
    loc: CheckLocationORM = Depends(_get_location_by_token),
):
    """
    Remote worker agents call this endpoint to report a check result.
    Stores the check with the location tag and updates last_seen_at.
    """
    allowed_statuses = {"UP", "DEGRADED", "DOWN"}
    if payload.status not in allowed_statuses:
        raise HTTPException(status_code=422, detail=f"status must be one of {allowed_statuses}")

    service = await db.get(ServiceORM, payload.service_id)
    if service is None:
        raise HTTPException(status_code=404, detail="Service not found")

    now = datetime.now(timezone.utc)

    db.add(CheckORM(
        service_id=payload.service_id,
        status=payload.status,
        latency=payload.latency,
        timestamp=now,
        location=loc.name,
    ))

    loc.last_seen_at = now

    await db.commit()
    return {"ok": True, "location": loc.name, "service_id": payload.service_id}

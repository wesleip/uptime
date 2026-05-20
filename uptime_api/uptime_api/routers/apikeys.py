import hashlib
import os
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db
from uptime_api.database.models import ApiKeyORM, UserORM
from uptime_api.utils.audit import audit as _audit

router = APIRouter()


def _hash_key(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def _generate_key() -> str:
    return "upk_" + os.urandom(32).hex()


class CreateKeyPayload(BaseModel):
    name: str
    expires_at: Optional[datetime] = None


class ApiKeyResponse(BaseModel):
    id: int
    name: str
    created_at: datetime
    expires_at: Optional[datetime]
    last_used_at: Optional[datetime]
    is_active: bool


@router.get("/", response_model=list[ApiKeyResponse])
async def list_api_keys(
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    result = await db.execute(
        select(ApiKeyORM)
        .where(ApiKeyORM.user_id == current_user.id)
        .order_by(ApiKeyORM.created_at.desc())
    )
    return [
        ApiKeyResponse(
            id=k.id,
            name=k.name,
            created_at=k.created_at,
            expires_at=k.expires_at,
            last_used_at=k.last_used_at,
            is_active=k.is_active,
        )
        for k in result.scalars().all()
    ]


@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_api_key(
    payload: CreateKeyPayload,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    if not payload.name.strip():
        raise HTTPException(status_code=422, detail="Name cannot be empty")

    raw_key = _generate_key()
    key = ApiKeyORM(
        user_id=current_user.id,
        name=payload.name.strip(),
        key_hash=_hash_key(raw_key),
        created_at=datetime.now(timezone.utc),
        expires_at=payload.expires_at,
        is_active=True,
    )
    db.add(key)
    _audit(db, current_user, "API_KEY_CREATED", None, payload.name.strip())
    await db.commit()
    await db.refresh(key)

    return {
        "id": key.id,
        "name": key.name,
        "key": raw_key,
        "created_at": key.created_at,
        "expires_at": key.expires_at,
    }


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_api_key(
    key_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    result = await db.execute(
        select(ApiKeyORM).where(ApiKeyORM.id == key_id)
    )
    key = result.scalar_one_or_none()
    if key is None or key.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="API key not found")
    _audit(db, current_user, "API_KEY_REVOKED", key.id, key.name)
    await db.delete(key)
    await db.commit()

import hashlib
from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request
from jwt import PyJWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.jwt import decode_token
from uptime_api.database.engine import AsyncSessionLocal
from uptime_api.database.models import ApiKeyORM, UserORM


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> UserORM:
    # --- API key via Authorization: Bearer upk_... ---
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer upk_"):
        raw_key = auth_header[len("Bearer "):]
        key_hash = hashlib.sha256(raw_key.encode()).hexdigest()
        result = await db.execute(
            select(ApiKeyORM).where(ApiKeyORM.key_hash == key_hash)
        )
        api_key = result.scalar_one_or_none()
        if api_key is None or not api_key.is_active:
            raise HTTPException(status_code=401, detail="Invalid or revoked API key")
        if api_key.expires_at and api_key.expires_at < datetime.now(timezone.utc):
            raise HTTPException(status_code=401, detail="API key expired")

        user_result = await db.execute(select(UserORM).where(UserORM.id == api_key.user_id))
        user = user_result.scalar_one_or_none()
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        if not user.is_active:
            raise HTTPException(status_code=403, detail="Account is deactivated")

        api_key.last_used_at = datetime.now(timezone.utc)
        await db.commit()
        return user

    # --- JWT via HTTP-only cookie ---
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = decode_token(token)
        user_id = int(payload["sub"])
    except (PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    result = await db.execute(select(UserORM).where(UserORM.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")
    return user


async def require_admin(
    current_user: UserORM = Depends(get_current_user),
) -> UserORM:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

import os

import bcrypt
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_db
from uptime_api.auth.jwt import create_access_token
from uptime_api.database.models import UserORM
from uptime_api.limiter import limiter

router = APIRouter()

# Secure by default. Set COOKIE_INSECURE=true only in local development.
_COOKIE_SECURE = os.getenv("COOKIE_INSECURE", "false").lower() != "true"
_COOKIE_MAX_AGE = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "480")) * 60


def _set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=_COOKIE_SECURE,
        samesite="strict",
        max_age=_COOKIE_MAX_AGE,
    )


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class SetupRequest(BaseModel):
    username: str
    email: EmailStr
    password: str
    area: str = "IT"


def _user_dict(user: UserORM) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "area": user.area,
        "role": user.role,
        "must_change_password": user.must_change_password,
    }


@router.post("/login")
@limiter.limit("5/minute")
async def login(request: Request, data: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(UserORM).where(UserORM.email == data.email))
    user = result.scalar_one_or_none()
    if user is None or not bcrypt.checkpw(
        data.password.encode(), user.hashed_password.encode()
    ):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token(user.id)
    _set_auth_cookie(response, token)
    return {"user": _user_dict(user)}


@router.post("/logout")
async def logout(response: Response):
    response.delete_cookie(key="access_token", samesite="strict")
    return {"ok": True}


@router.get("/setup-status")
async def setup_status(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(func.count()).select_from(UserORM))
    count = result.scalar_one()
    return {"required": count == 0}


@router.post("/setup", status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def setup(request: Request, data: SetupRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(func.count()).select_from(UserORM))
    if result.scalar_one() > 0:
        raise HTTPException(status_code=409, detail="Setup already completed")

    hashed = bcrypt.hashpw(data.password.encode(), bcrypt.gensalt()).decode()
    user = UserORM(
        username=data.username,
        email=data.email,
        hashed_password=hashed,
        area=data.area,
        role="admin",
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return _user_dict(user)

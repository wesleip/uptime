import bcrypt
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db, require_admin
from uptime_api.database.models import UserORM
from uptime_api.limiter import limiter
from uptime_api.utils.audit import audit as _audit
from uptime_api.schemas.users import (
    AdminSetPasswordSchema,
    ChangePasswordSchema,
    UserListPublicSchema,
    UserPublicSchema,
    UserSchema,
)

router = APIRouter()


def _to_public(u: UserORM) -> UserPublicSchema:
    return UserPublicSchema(
        id=u.id,
        username=u.username,
        email=u.email,
        area=u.area,
        role=u.role,
        must_change_password=u.must_change_password,
        is_active=u.is_active,
    )


@router.post(
    path="/",
    status_code=status.HTTP_201_CREATED,
    response_model=UserPublicSchema,
)
@limiter.limit("20/minute")
async def create_user(
    request: Request,
    user: UserSchema,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    if not user.password:
        raise HTTPException(status_code=400, detail="Password is required")

    existing = await db.execute(select(UserORM).where(UserORM.email == user.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Email already registered")

    hashed = bcrypt.hashpw(user.password.encode(), bcrypt.gensalt()).decode()
    new_user = UserORM(
        username=user.username,
        email=user.email,
        hashed_password=hashed,
        area=user.area,
        role=user.role,
        must_change_password=True,
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    return _to_public(new_user)


@router.get(
    path="/",
    status_code=status.HTTP_200_OK,
    response_model=UserListPublicSchema,
)
async def list_users(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    result = await db.execute(select(UserORM))
    users = result.scalars().all()
    return {"users": [_to_public(u) for u in users]}


@router.put(
    path="/{user_id}",
    status_code=status.HTTP_200_OK,
    response_model=UserPublicSchema,
)
async def update_user(
    user_id: int,
    user: UserSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    if current_user.role != "admin" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Not authorized")

    result = await db.execute(select(UserORM).where(UserORM.id == user_id))
    existing = result.scalar_one_or_none()
    if not existing:
        raise HTTPException(status_code=404, detail="User not found")

    existing.username = user.username
    existing.email = user.email
    existing.area = user.area
    # Role changes are handled exclusively by the promote/demote endpoints.
    # Never overwrite the role of a user who is already admin, and never
    # silently apply the schema default ("user") to a non-admin either.
    if user.role and current_user.role == "admin" and existing.role != "admin":
        existing.role = user.role
    if user.password:
        existing.hashed_password = bcrypt.hashpw(
            user.password.encode(), bcrypt.gensalt()
        ).decode()

    await db.commit()
    await db.refresh(existing)
    return _to_public(existing)


@router.delete(
    path="/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    if current_user.id == user_id:
        raise HTTPException(
            status_code=400, detail="Cannot delete your own account"
        )

    result = await db.execute(select(UserORM).where(UserORM.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    await db.delete(user)
    await db.commit()


@router.post("/{user_id}/deactivate", response_model=UserPublicSchema)
async def deactivate_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    if current_user.id == user_id:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own account")
    result = await db.execute(select(UserORM).where(UserORM.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_active = False
    _audit(db, current_user, "USER_DEACTIVATED", user.id, user.username)
    await db.commit()
    await db.refresh(user)
    return _to_public(user)


@router.post("/{user_id}/reactivate", response_model=UserPublicSchema)
async def reactivate_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    result = await db.execute(select(UserORM).where(UserORM.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_active = True
    _audit(db, current_user, "USER_REACTIVATED", user.id, user.username)
    await db.commit()
    await db.refresh(user)
    return _to_public(user)


@router.put("/me/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_own_password(
    data: ChangePasswordSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    if not bcrypt.checkpw(data.current_password.encode(), current_user.hashed_password.encode()):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if len(data.new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
    current_user.hashed_password = bcrypt.hashpw(data.new_password.encode(), bcrypt.gensalt()).decode()
    current_user.must_change_password = False
    _audit(db, current_user, "PASSWORD_CHANGED", current_user.id, current_user.username)
    await db.commit()


@router.put("/{user_id}/password", status_code=status.HTTP_204_NO_CONTENT)
async def admin_set_password(
    user_id: int,
    data: AdminSetPasswordSchema,
    db: AsyncSession = Depends(get_db),
    current_user: UserORM = Depends(require_admin),
):
    if len(data.new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
    result = await db.execute(select(UserORM).where(UserORM.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.hashed_password = bcrypt.hashpw(data.new_password.encode(), bcrypt.gensalt()).decode()
    user.must_change_password = True
    _audit(db, current_user, "PASSWORD_RESET", user.id, user.username)
    await db.commit()

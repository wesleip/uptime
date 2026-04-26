import bcrypt
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db, require_admin
from uptime_api.database.models import UserORM
from uptime_api.schemas.users import (
    UserListPublicSchema,
    UserPublicSchema,
    UserSchema,
)

router = APIRouter()


@router.post(
    path="/",
    status_code=status.HTTP_201_CREATED,
    response_model=UserPublicSchema,
)
async def create_user(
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
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    return UserPublicSchema(
        id=new_user.id,
        username=new_user.username,
        email=new_user.email,
        area=new_user.area,
        role=new_user.role,
    )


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
    return {
        "users": [
            UserPublicSchema(
                id=u.id,
                username=u.username,
                email=u.email,
                area=u.area,
                role=u.role,
            )
            for u in users
        ]
    }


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
    if user.role and current_user.role == "admin":
        existing.role = user.role
    if user.password:
        existing.hashed_password = bcrypt.hashpw(
            user.password.encode(), bcrypt.gensalt()
        ).decode()

    await db.commit()
    await db.refresh(existing)
    return UserPublicSchema(
        id=existing.id,
        username=existing.username,
        email=existing.email,
        area=existing.area,
        role=existing.role,
    )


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

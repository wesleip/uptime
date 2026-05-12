from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.auth.dependencies import get_current_user, get_db, require_admin
from uptime_api.database.models import ServiceGroupORM, ServiceORM, UserORM
from uptime_api.schemas.groups import ServiceGroupCreate, ServiceGroupPublic

router = APIRouter()


@router.get("/", response_model=list[ServiceGroupPublic])
async def list_groups(
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(get_current_user),
):
    result = await db.execute(select(ServiceGroupORM).order_by(ServiceGroupORM.name))
    return [
        ServiceGroupPublic(id=g.id, name=g.name, description=g.description, color=g.color)
        for g in result.scalars().all()
    ]


@router.post("/", response_model=ServiceGroupPublic, status_code=status.HTTP_201_CREATED)
async def create_group(
    body: ServiceGroupCreate,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    group = ServiceGroupORM(name=body.name, description=body.description, color=body.color)
    db.add(group)
    await db.commit()
    await db.refresh(group)
    return ServiceGroupPublic(id=group.id, name=group.name, description=group.description, color=group.color)


@router.put("/{group_id}", response_model=ServiceGroupPublic)
async def update_group(
    group_id: int,
    body: ServiceGroupCreate,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    result = await db.execute(select(ServiceGroupORM).where(ServiceGroupORM.id == group_id))
    group = result.scalar_one_or_none()
    if group is None:
        raise HTTPException(status_code=404, detail="Group not found")
    group.name = body.name
    group.description = body.description
    group.color = body.color
    await db.commit()
    await db.refresh(group)
    return ServiceGroupPublic(id=group.id, name=group.name, description=group.description, color=group.color)


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_group(
    group_id: int,
    db: AsyncSession = Depends(get_db),
    _: UserORM = Depends(require_admin),
):
    result = await db.execute(select(ServiceGroupORM).where(ServiceGroupORM.id == group_id))
    group = result.scalar_one_or_none()
    if group is None:
        raise HTTPException(status_code=404, detail="Group not found")
    # Unlink services before deletion (FK is SET NULL but let's be explicit)
    await db.execute(
        ServiceORM.__table__.update()
        .where(ServiceORM.group_id == group_id)
        .values(group_id=None)
    )
    await db.delete(group)
    await db.commit()

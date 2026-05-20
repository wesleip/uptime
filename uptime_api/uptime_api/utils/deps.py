from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from uptime_api.database.models import ServiceORM


async def validate_depends_on(
    db: AsyncSession,
    new_parent_id: int,
    service_id: Optional[int] = None,
) -> None:
    """
    Validate a depends_on assignment:
      1. The parent service must exist.
      2. The assignment must not create a dependency cycle.

    service_id=None means the caller is creating a new service (cycles
    are impossible in that case, but we still verify the parent exists).
    """
    # 1. Parent must exist
    result = await db.execute(select(ServiceORM).where(ServiceORM.id == new_parent_id))
    if result.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=400,
            detail=f"depends_on service {new_parent_id} does not exist",
        )

    # 2. Cycle detection — only relevant when updating an existing service
    if service_id is None:
        return

    # Load the full dependency map: {id: depends_on_id}
    rows = await db.execute(select(ServiceORM.id, ServiceORM.depends_on))
    dep_map: dict[int, Optional[int]] = {row.id: row.depends_on for row in rows}

    # Simulate the proposed edge: service_id -> new_parent_id
    dep_map[service_id] = new_parent_id

    # Walk from new_parent_id upward; if we reach service_id, it's a cycle
    visited: set[int] = set()
    current: Optional[int] = new_parent_id
    while current is not None:
        if current == service_id:
            raise HTTPException(
                status_code=400,
                detail="Circular dependency detected: this assignment would create a dependency cycle",
            )
        if current in visited:
            break
        visited.add(current)
        current = dep_map.get(current)

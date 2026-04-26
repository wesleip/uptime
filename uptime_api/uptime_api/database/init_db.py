import os

import bcrypt
from sqlalchemy import select

from uptime_api.database.engine import AsyncSessionLocal
from uptime_api.database.models import UserORM


async def init_db() -> None:
    """Seed default data after Alembic has applied all migrations."""
    async with AsyncSessionLocal() as session:
        # Seed admin user only when explicitly requested via env var
        if os.getenv("SEED_ADMIN", "false").lower() == "true":
            result = await session.execute(
                select(UserORM).where(UserORM.email == "admin@uptime.com")
            )
            if result.scalar_one_or_none() is None:
                hashed = bcrypt.hashpw(b"admin123", bcrypt.gensalt()).decode()
                session.add(
                    UserORM(
                        username="Admin",
                        email="admin@uptime.com",
                        hashed_password=hashed,
                        area="IT",
                        role="admin",
                    )
                )
            await session.commit()

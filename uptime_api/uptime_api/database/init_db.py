import os

import bcrypt
from sqlalchemy import select

from uptime_api.database.engine import AsyncSessionLocal, Base, engine
from uptime_api.database.models import SettingsORM, UserORM


async def init_db() -> None:
    """Create all tables and seed default data (idempotent)."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as session:
        # Seed default settings row (id=1)
        result = await session.execute(
            select(SettingsORM).where(SettingsORM.id == 1)
        )
        if result.scalar_one_or_none() is None:
            session.add(SettingsORM(id=1))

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

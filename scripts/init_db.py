import asyncio

from app.db.base import Base
from app.db.session import AsyncSessionLocal, engine
from app.core.config import settings
from app.core.security import get_password_hash
from app.models.user import User
from sqlalchemy import select
import app.models  # noqa: F401


async def init_models() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as session:
        result = await session.execute(select(User).where(User.username == settings.admin_username))
        existing = result.scalar_one_or_none()
        if not existing:
            admin = User(
                email=None,
                username=settings.admin_username,
                hashed_password=get_password_hash(settings.admin_password),
                is_admin=True,
            )
            session.add(admin)
            await session.commit()


if __name__ == "__main__":
    asyncio.run(init_models())

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Folder(Base):
    __tablename__ = "folders"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), index=True)
    name_enc: Mapped[str] = mapped_column(String(1024))
    name_nonce: Mapped[str] = mapped_column(String(255))
    parent_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("folders.id"), nullable=True)
    key_enc: Mapped[str] = mapped_column(String(1024))
    key_nonce: Mapped[str] = mapped_column(String(255))
    is_locked: Mapped[bool] = mapped_column(Boolean, default=False)
    lock_salt: Mapped[str | None] = mapped_column(String(255), nullable=True)
    lock_iters: Mapped[int | None] = mapped_column(Integer, nullable=True)
    lock_key_enc: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    lock_key_nonce: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

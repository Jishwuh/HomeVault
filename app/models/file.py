import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class FileObject(Base):
    __tablename__ = "files"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), index=True)
    folder_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("folders.id"), nullable=True)
    name_enc: Mapped[str] = mapped_column(String(1024))
    name_nonce: Mapped[str] = mapped_column(String(255))
    mime_enc: Mapped[str] = mapped_column(String(1024))
    mime_nonce: Mapped[str] = mapped_column(String(255))
    file_key_enc: Mapped[str] = mapped_column(String(1024))
    file_key_nonce: Mapped[str] = mapped_column(String(255))
    size_enc: Mapped[str] = mapped_column(String(255))
    size_nonce: Mapped[str] = mapped_column(String(255))
    storage_path: Mapped[str] = mapped_column(String(1024), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

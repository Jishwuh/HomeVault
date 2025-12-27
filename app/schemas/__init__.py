from datetime import datetime
import uuid

from pydantic import BaseModel


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    key_bundle: dict | None = None


class UserCreate(BaseModel):
    username: str
    password: str
    kdf_salt: str
    kdf_iters: int
    wrapped_master_key: str
    wrapped_master_key_nonce: str
    recovery_wrapped_key: str
    recovery_wrapped_key_nonce: str


class UserOut(BaseModel):
    id: str
    username: str
    is_active: bool
    is_admin: bool

    class Config:
        from_attributes = True


class KeyBundle(BaseModel):
    kdf_salt: str | None
    kdf_iters: int | None
    wrapped_master_key: str | None
    wrapped_master_key_nonce: str | None
    recovery_wrapped_key: str | None
    recovery_wrapped_key_nonce: str | None


class FolderCreate(BaseModel):
    parent_id: str | None = None
    name_enc: str
    name_nonce: str
    key_enc: str
    key_nonce: str
    is_locked: bool = False
    lock_salt: str | None = None
    lock_iters: int | None = None
    lock_key_enc: str | None = None
    lock_key_nonce: str | None = None


class FolderUpdate(BaseModel):
    parent_id: str | None = None
    name_enc: str
    name_nonce: str
    key_enc: str
    key_nonce: str


class FolderLockUpdate(BaseModel):
    is_locked: bool
    lock_salt: str | None = None
    lock_iters: int | None = None
    lock_key_enc: str | None = None
    lock_key_nonce: str | None = None


class FolderOut(BaseModel):
    id: uuid.UUID
    parent_id: uuid.UUID | None = None
    name_enc: str
    name_nonce: str
    key_enc: str
    key_nonce: str
    is_locked: bool
    lock_salt: str | None = None
    lock_iters: int | None = None
    lock_key_enc: str | None = None
    lock_key_nonce: str | None = None
    created_at: datetime

    class Config:
        from_attributes = True


class FileOut(BaseModel):
    id: uuid.UUID
    folder_id: uuid.UUID | None = None
    name_enc: str
    name_nonce: str
    mime_enc: str
    mime_nonce: str
    file_key_enc: str
    file_key_nonce: str
    size_enc: str
    size_nonce: str
    created_at: datetime

    class Config:
        from_attributes = True


class FileUpdate(BaseModel):
    folder_id: str | None = None
    name_enc: str
    name_nonce: str
    mime_enc: str
    mime_nonce: str
    file_key_enc: str
    file_key_nonce: str
    size_enc: str
    size_nonce: str


class FileCopy(BaseModel):
    folder_id: str | None = None
    name_enc: str
    name_nonce: str
    mime_enc: str
    mime_nonce: str
    file_key_enc: str
    file_key_nonce: str
    size_enc: str
    size_nonce: str


class AdminResetRequest(BaseModel):
    new_password: str

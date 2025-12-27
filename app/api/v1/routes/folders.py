import aiofiles
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.file import FileObject
from app.models.folder import Folder
from app.models.user import User
from app.schemas import FolderCreate, FolderLockUpdate, FolderOut, FolderUpdate
from app.services.storage import make_storage_path

router = APIRouter(prefix="/folders", tags=["folders"])


@router.get("/", response_model=list[FolderOut])
async def list_folders(
    parent_id: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[FolderOut]:
    query = select(Folder).where(Folder.owner_id == current_user.id)
    if parent_id:
        query = query.where(Folder.parent_id == parent_id)
    result = await db.execute(query)
    return list(result.scalars().all())


@router.post("/", response_model=FolderOut)
async def create_folder(
    payload: FolderCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FolderOut:
    folder = Folder(
        owner_id=current_user.id,
        parent_id=payload.parent_id,
        name_enc=payload.name_enc,
        name_nonce=payload.name_nonce,
        key_enc=payload.key_enc,
        key_nonce=payload.key_nonce,
        is_locked=payload.is_locked,
        lock_salt=payload.lock_salt,
        lock_iters=payload.lock_iters,
        lock_key_enc=payload.lock_key_enc,
        lock_key_nonce=payload.lock_key_nonce,
    )
    db.add(folder)
    await db.commit()
    await db.refresh(folder)
    return folder


@router.patch("/{folder_id}")
async def update_folder(
    folder_id: str,
    payload: FolderUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    result = await db.execute(
        select(Folder).where(Folder.id == folder_id, Folder.owner_id == current_user.id)
    )
    folder = result.scalar_one_or_none()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")

    folder.parent_id = payload.parent_id
    folder.name_enc = payload.name_enc
    folder.name_nonce = payload.name_nonce
    folder.key_enc = payload.key_enc
    folder.key_nonce = payload.key_nonce
    db.add(folder)
    await db.commit()
    return {"status": "updated"}


@router.delete("/{folder_id}")
async def delete_folder(
    folder_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    result = await db.execute(
        select(Folder).where(Folder.id == folder_id, Folder.owner_id == current_user.id)
    )
    folder = result.scalar_one_or_none()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")

    await _delete_folder_tree(db, current_user, folder)
    await db.commit()
    return {"status": "deleted"}


async def _delete_folder_tree(db: AsyncSession, current_user: User, folder: Folder) -> None:
    result = await db.execute(
        select(FileObject).where(
            FileObject.owner_id == current_user.id,
            FileObject.folder_id == folder.id,
        )
    )
    files = result.scalars().all()
    for file in files:
        try:
            Path(file.storage_path).unlink(missing_ok=True)
        except OSError:
            pass
        await db.delete(file)

    result = await db.execute(
        select(Folder).where(
            Folder.owner_id == current_user.id,
            Folder.parent_id == folder.id,
        )
    )
    children = result.scalars().all()
    for child in children:
        await _delete_folder_tree(db, current_user, child)

    await db.delete(folder)


@router.patch("/{folder_id}/lock")
async def update_folder_lock(
    folder_id: str,
    payload: FolderLockUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    result = await db.execute(
        select(Folder).where(Folder.id == folder_id, Folder.owner_id == current_user.id)
    )
    folder = result.scalar_one_or_none()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")

    folder.is_locked = payload.is_locked
    folder.lock_salt = payload.lock_salt
    folder.lock_iters = payload.lock_iters
    folder.lock_key_enc = payload.lock_key_enc
    folder.lock_key_nonce = payload.lock_key_nonce
    db.add(folder)
    await db.commit()
    return {"status": "updated"}


async def _copy_files(
    db: AsyncSession,
    current_user: User,
    source_folder_id: str,
    target_folder_id: str,
) -> None:
    result = await db.execute(
        select(FileObject).where(
            FileObject.owner_id == current_user.id,
            FileObject.folder_id == source_folder_id,
        )
    )
    files = result.scalars().all()
    for file in files:
        storage_path = make_storage_path(str(current_user.id), "copy.bin")
        async with aiofiles.open(file.storage_path, "rb") as source:
            data = await source.read()
        async with aiofiles.open(storage_path, "wb") as target:
            await target.write(data)

        new_obj = FileObject(
            owner_id=current_user.id,
            folder_id=target_folder_id,
            name_enc=file.name_enc,
            name_nonce=file.name_nonce,
            mime_enc=file.mime_enc,
            mime_nonce=file.mime_nonce,
            file_key_enc=file.file_key_enc,
            file_key_nonce=file.file_key_nonce,
            size_enc=file.size_enc,
            size_nonce=file.size_nonce,
            storage_path=str(storage_path),
        )
        db.add(new_obj)


async def _copy_folder_tree(
    db: AsyncSession,
    current_user: User,
    source_folder: Folder,
    target_parent_id: str | None,
    name_enc: str,
    name_nonce: str,
    key_enc: str,
    key_nonce: str,
) -> Folder:
    new_folder = Folder(
        owner_id=current_user.id,
        parent_id=target_parent_id,
        name_enc=name_enc,
        name_nonce=name_nonce,
        key_enc=key_enc,
        key_nonce=key_nonce,
        is_locked=source_folder.is_locked,
        lock_salt=source_folder.lock_salt,
        lock_iters=source_folder.lock_iters,
        lock_key_enc=source_folder.lock_key_enc,
        lock_key_nonce=source_folder.lock_key_nonce,
    )
    db.add(new_folder)
    await db.flush()

    await _copy_files(db, current_user, str(source_folder.id), str(new_folder.id))

    result = await db.execute(
        select(Folder).where(
            Folder.owner_id == current_user.id,
            Folder.parent_id == source_folder.id,
        )
    )
    children = result.scalars().all()
    for child in children:
        await _copy_folder_tree(
            db,
            current_user,
            child,
            str(new_folder.id),
            child.name_enc,
            child.name_nonce,
            child.key_enc,
            child.key_nonce,
        )

    return new_folder


@router.post("/{folder_id}/copy", response_model=FolderOut)
async def copy_folder(
    folder_id: str,
    payload: FolderCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FolderOut:
    result = await db.execute(
        select(Folder).where(
            Folder.id == folder_id,
            Folder.owner_id == current_user.id,
        )
    )
    source = result.scalar_one_or_none()
    if not source:
        raise HTTPException(status_code=404, detail="Folder not found")

    new_folder = await _copy_folder_tree(
        db,
        current_user,
        source,
        payload.parent_id,
        payload.name_enc,
        payload.name_nonce,
        payload.key_enc,
        payload.key_nonce,
    )
    await db.commit()
    await db.refresh(new_folder)
    return new_folder

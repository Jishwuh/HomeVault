import aiofiles
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.file import FileObject
from app.models.user import User
from app.schemas import FileCopy, FileOut, FileUpdate
from app.services.storage import make_storage_path

router = APIRouter(prefix="/files", tags=["files"])


@router.get("/", response_model=list[FileOut])
async def list_files(
    folder_id: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[FileOut]:
    query = select(FileObject).where(FileObject.owner_id == current_user.id)
    if folder_id:
        query = query.where(FileObject.folder_id == folder_id)
    result = await db.execute(query)
    return list(result.scalars().all())


@router.post("/upload", response_model=FileOut)
async def upload_file(
    upload: UploadFile = File(...),
    name_enc: str = Form(...),
    name_nonce: str = Form(...),
    mime_enc: str = Form(...),
    mime_nonce: str = Form(...),
    file_key_enc: str = Form(...),
    file_key_nonce: str = Form(...),
    size_enc: str = Form(...),
    size_nonce: str = Form(...),
    folder_id: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileOut:
    if folder_id == "":
        folder_id = None
    data = await upload.read()
    storage_path = make_storage_path(str(current_user.id), upload.filename or "upload.bin")
    async with aiofiles.open(storage_path, "wb") as handle:
        await handle.write(data)

    obj = FileObject(
        owner_id=current_user.id,
        folder_id=folder_id,
        name_enc=name_enc,
        name_nonce=name_nonce,
        mime_enc=mime_enc,
        mime_nonce=mime_nonce,
        file_key_enc=file_key_enc,
        file_key_nonce=file_key_nonce,
        size_enc=size_enc,
        size_nonce=size_nonce,
        storage_path=str(storage_path),
    )
    db.add(obj)
    await db.commit()
    await db.refresh(obj)
    return obj


@router.get("/{file_id}/download")
async def download_file(
    file_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    result = await db.execute(
        select(FileObject).where(
            FileObject.id == file_id,
            FileObject.owner_id == current_user.id,
        )
    )
    obj = result.scalar_one_or_none()
    if not obj:
        raise HTTPException(status_code=404, detail="File not found")

    async with aiofiles.open(obj.storage_path, "rb") as handle:
        data = await handle.read()
    return Response(content=data, media_type="application/octet-stream")


@router.delete("/{file_id}")
async def delete_file(
    file_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    result = await db.execute(
        select(FileObject).where(
            FileObject.id == file_id,
            FileObject.owner_id == current_user.id,
        )
    )
    obj = result.scalar_one_or_none()
    if not obj:
        raise HTTPException(status_code=404, detail="File not found")

    try:
        Path(obj.storage_path).unlink(missing_ok=True)
    except OSError:
        pass

    await db.delete(obj)
    await db.commit()
    return {"status": "deleted"}


@router.patch("/{file_id}")
async def update_file(
    file_id: str,
    payload: FileUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    result = await db.execute(
        select(FileObject).where(
            FileObject.id == file_id,
            FileObject.owner_id == current_user.id,
        )
    )
    obj = result.scalar_one_or_none()
    if not obj:
        raise HTTPException(status_code=404, detail="File not found")

    obj.folder_id = payload.folder_id
    obj.name_enc = payload.name_enc
    obj.name_nonce = payload.name_nonce
    obj.mime_enc = payload.mime_enc
    obj.mime_nonce = payload.mime_nonce
    obj.file_key_enc = payload.file_key_enc
    obj.file_key_nonce = payload.file_key_nonce
    obj.size_enc = payload.size_enc
    obj.size_nonce = payload.size_nonce
    db.add(obj)
    await db.commit()
    return {"status": "updated"}


@router.post("/{file_id}/copy", response_model=FileOut)
async def copy_file(
    file_id: str,
    payload: FileCopy,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileOut:
    result = await db.execute(
        select(FileObject).where(
            FileObject.id == file_id,
            FileObject.owner_id == current_user.id,
        )
    )
    obj = result.scalar_one_or_none()
    if not obj:
        raise HTTPException(status_code=404, detail="File not found")

    storage_path = make_storage_path(str(current_user.id), "copy.bin")
    async with aiofiles.open(obj.storage_path, "rb") as source:
        data = await source.read()
    async with aiofiles.open(storage_path, "wb") as target:
        await target.write(data)

    new_obj = FileObject(
        owner_id=current_user.id,
        folder_id=payload.folder_id,
        name_enc=payload.name_enc,
        name_nonce=payload.name_nonce,
        mime_enc=payload.mime_enc,
        mime_nonce=payload.mime_nonce,
        file_key_enc=payload.file_key_enc,
        file_key_nonce=payload.file_key_nonce,
        size_enc=payload.size_enc,
        size_nonce=payload.size_nonce,
        storage_path=str(storage_path),
    )
    db.add(new_obj)
    await db.commit()
    await db.refresh(new_obj)
    return new_obj

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import create_access_token, get_password_hash, verify_password
from app.db.session import get_db
from app.models.user import User
from app.core.deps import get_current_user
from app.schemas import KeyBundle, Token, UserCreate, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserOut)
async def register(user_in: UserCreate, db: AsyncSession = Depends(get_db)) -> UserOut:
    result = await db.execute(select(User).where(User.username == user_in.username))
    existing = result.scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User already exists")

    user = User(
        username=user_in.username,
        hashed_password=get_password_hash(user_in.password),
        kdf_salt=user_in.kdf_salt,
        kdf_iters=user_in.kdf_iters,
        wrapped_master_key=user_in.wrapped_master_key,
        wrapped_master_key_nonce=user_in.wrapped_master_key_nonce,
        recovery_wrapped_key=user_in.recovery_wrapped_key,
        recovery_wrapped_key_nonce=user_in.recovery_wrapped_key_nonce,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return UserOut(
        id=str(user.id),
        username=user.username,
        is_active=user.is_active,
        is_admin=user.is_admin,
    )


@router.post("/token", response_model=Token)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
) -> Token:
    result = await db.execute(select(User).where(User.username == form_data.username))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    now = datetime.now(timezone.utc)
    if user.locked_until and user.locked_until > now:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account locked")

    if not verify_password(form_data.password, user.hashed_password):
        user.failed_attempts += 1
        if user.failed_attempts >= settings.max_login_attempts:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
        db.add(user)
        await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    user.failed_attempts = 0
    user.locked_until = None
    db.add(user)
    await db.commit()

    token = create_access_token(str(user.id))
    key_bundle = {
        "kdf_salt": user.kdf_salt,
        "kdf_iters": user.kdf_iters,
        "wrapped_master_key": user.wrapped_master_key,
        "wrapped_master_key_nonce": user.wrapped_master_key_nonce,
        "recovery_wrapped_key": user.recovery_wrapped_key,
        "recovery_wrapped_key_nonce": user.recovery_wrapped_key_nonce,
    }
    return Token(access_token=token, key_bundle=key_bundle)


@router.get("/key", response_model=KeyBundle)
async def get_key_bundle(current_user: User = Depends(get_current_user)) -> KeyBundle:
    return KeyBundle(
        kdf_salt=current_user.kdf_salt,
        kdf_iters=current_user.kdf_iters,
        wrapped_master_key=current_user.wrapped_master_key,
        wrapped_master_key_nonce=current_user.wrapped_master_key_nonce,
        recovery_wrapped_key=current_user.recovery_wrapped_key,
        recovery_wrapped_key_nonce=current_user.recovery_wrapped_key_nonce,
    )

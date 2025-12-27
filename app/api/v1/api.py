from fastapi import APIRouter

from app.api.v1.routes import auth, files, folders, users

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(files.router)
api_router.include_router(folders.router)
api_router.include_router(users.router)

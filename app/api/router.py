from fastapi import APIRouter

from app.api.routers import auth, halls, tariffs, trainers

api_router = APIRouter()
for module in (auth, trainers, halls, tariffs):
    api_router.include_router(module.router)

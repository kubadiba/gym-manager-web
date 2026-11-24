from fastapi import APIRouter

from app.api.routers import auth, clients, halls, memberships, payments, tariffs, trainers, visits

api_router = APIRouter()
for module in (auth, clients, trainers, halls, tariffs, memberships, visits, payments):
    api_router.include_router(module.router)

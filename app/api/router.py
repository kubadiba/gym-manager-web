from fastapi import APIRouter

from app.api.routers import (
    auth,
    clients,
    halls,
    memberships,
    payments,
    sessions,
    tariffs,
    trainers,
    visits,
)

api_router = APIRouter()
for module in (auth, clients, trainers, halls, tariffs, memberships, visits, sessions, payments):
    api_router.include_router(module.router)

from fastapi import APIRouter

from app.api.routers import (
    auth,
    clients,
    halls,
    me,
    memberships,
    notifications,
    payments,
    reports,
    sessions,
    settings,
    tariffs,
    trainers,
    visits,
)

api_router = APIRouter()
for module in (
    auth,
    clients,
    trainers,
    halls,
    tariffs,
    memberships,
    visits,
    sessions,
    payments,
    notifications,
    me,
    reports,
    settings,
):
    api_router.include_router(module.router)

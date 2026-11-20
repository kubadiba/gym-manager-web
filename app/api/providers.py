"""Service providers for FastAPI dependency injection (composition root of the API layer)."""
from fastapi import Depends

from app.core.deps import get_uow
from app.repositories import UnitOfWork
from app.services.auth_service import AuthService


def get_auth_service(uow: UnitOfWork = Depends(get_uow)) -> AuthService:
    return AuthService(uow)

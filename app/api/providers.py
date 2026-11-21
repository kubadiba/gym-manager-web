"""Service providers for FastAPI dependency injection (composition root of the API layer)."""
from fastapi import Depends

from app.core.deps import get_uow
from app.repositories import UnitOfWork
from app.services.auth_service import AuthService
from app.services.catalog_service import HallService, TariffService
from app.services.trainer_service import TrainerService


def get_auth_service(uow: UnitOfWork = Depends(get_uow)) -> AuthService:
    return AuthService(uow)


def get_hall_service(uow: UnitOfWork = Depends(get_uow)) -> HallService:
    return HallService(uow)


def get_tariff_service(uow: UnitOfWork = Depends(get_uow)) -> TariffService:
    return TariffService(uow)


def get_trainer_service(uow: UnitOfWork = Depends(get_uow)) -> TrainerService:
    return TrainerService(uow, AuthService(uow))

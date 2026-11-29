"""Service providers for FastAPI dependency injection (composition root of the API layer)."""
from fastapi import Depends

from app.core.deps import get_uow
from app.repositories import UnitOfWork
from app.services.auth_service import AuthService
from app.services.booking_service import BookingService
from app.services.catalog_service import HallService, TariffService
from app.services.report_facade import ReportFacade
from app.services.session_service import SessionService
from app.services.client_service import ClientService
from app.services.membership_service import MembershipService
from app.services.notification_service import NotificationService
from app.services.payment_service import PaymentService
from app.services.settings_service import SettingsService
from app.services.trainer_service import TrainerService
from app.services.visit_service import VisitService


def get_auth_service(uow: UnitOfWork = Depends(get_uow)) -> AuthService:
    return AuthService(uow)


def get_hall_service(uow: UnitOfWork = Depends(get_uow)) -> HallService:
    return HallService(uow)


def get_tariff_service(uow: UnitOfWork = Depends(get_uow)) -> TariffService:
    return TariffService(uow)


def get_trainer_service(uow: UnitOfWork = Depends(get_uow)) -> TrainerService:
    return TrainerService(uow, AuthService(uow))


def get_membership_service(uow: UnitOfWork = Depends(get_uow)) -> MembershipService:
    return MembershipService(uow)


def get_client_service(
    uow: UnitOfWork = Depends(get_uow),
    memberships: MembershipService = Depends(get_membership_service),
) -> ClientService:
    return ClientService(uow, memberships)


def get_visit_service(uow: UnitOfWork = Depends(get_uow)) -> VisitService:
    return VisitService(uow)


def get_session_service(uow: UnitOfWork = Depends(get_uow)) -> SessionService:
    return SessionService(uow)


def get_booking_service(
    uow: UnitOfWork = Depends(get_uow),
    sessions: SessionService = Depends(get_session_service),
) -> BookingService:
    return BookingService(uow, sessions)


def get_notification_service(
    uow: UnitOfWork = Depends(get_uow),
    memberships: MembershipService = Depends(get_membership_service),
) -> NotificationService:
    return NotificationService(uow, memberships)


def get_settings_service(uow: UnitOfWork = Depends(get_uow)) -> SettingsService:
    return SettingsService(uow)


def get_report_facade(
    uow: UnitOfWork = Depends(get_uow),
    memberships: MembershipService = Depends(get_membership_service),
    sessions: SessionService = Depends(get_session_service),
) -> ReportFacade:
    return ReportFacade(uow, memberships, sessions)


def get_payment_service(uow: UnitOfWork = Depends(get_uow)) -> PaymentService:
    return PaymentService(uow)

"""Unit of Work.

Pattern: Unit of Work — groups all repositories that share one DB transaction and exposes a
single ``commit``/``rollback``. Services depend on this abstraction (SOLID DIP), receive it via
FastAPI ``Depends`` (Dependency Injection) and never touch the SQLAlchemy session directly.
"""
from sqlalchemy.orm import Session

from app.repositories.repositories import (
    BookingRepository,
    ClientRepository,
    HallRepository,
    MembershipRepository,
    NotificationRepository,
    PaymentRepository,
    SessionRepository,
    SettingRepository,
    TariffRepository,
    TrainerRepository,
    UserRepository,
    VisitRepository,
)


class UnitOfWork:
    def __init__(self, session: Session):
        self.session = session
        self.users = UserRepository(session)
        self.clients = ClientRepository(session)
        self.trainers = TrainerRepository(session)
        self.halls = HallRepository(session)
        self.tariffs = TariffRepository(session)
        self.memberships = MembershipRepository(session)
        self.visits = VisitRepository(session)
        self.sessions = SessionRepository(session)
        self.bookings = BookingRepository(session)
        self.payments = PaymentRepository(session)
        self.notifications = NotificationRepository(session)
        self.settings = SettingRepository(session)

    def commit(self) -> None:
        self.session.commit()

    def rollback(self) -> None:
        self.session.rollback()

    def refresh(self, entity) -> None:
        self.session.refresh(entity)

    def expire_all(self) -> None:
        self.session.expire_all()

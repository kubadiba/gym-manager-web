"""Concrete repositories — one per aggregate root."""
import json
from datetime import date, datetime, time, timedelta

from sqlalchemy import func, select

from app.models import (
    Booking,
    Client,
    Hall,
    Membership,
    Notification,
    Payment,
    Setting,
    TariffPlan,
    Trainer,
    TrainingSession,
    User,
    Visit,
)
from app.repositories.base import BaseRepository


def day_bounds(day: date) -> tuple[datetime, datetime]:
    start = datetime.combine(day, time.min)
    return start, start + timedelta(days=1)


class UserRepository(BaseRepository[User]):
    model = User

    def by_email(self, email: str) -> User | None:
        return self.session.scalar(select(User).where(func.lower(User.email) == email.lower()))

    def by_client_id(self, client_id: int) -> User | None:
        return self.session.scalar(select(User).where(User.client_id == client_id))


class ClientRepository(BaseRepository[Client]):
    model = Client

    def search(self, text: str | None = None) -> list[Client]:
        clients = list(self.session.scalars(select(Client).order_by(Client.full_name)))
        if not text or not text.strip():
            return clients
        # SQLite's LIKE/LOWER are ASCII-only, so Cyrillic case-insensitive search is done in Python.
        needle = text.strip().casefold()
        return [
            c
            for c in clients
            if needle in c.full_name.casefold()
            or needle in (c.phone or "").casefold()
            or needle in (c.email or "").casefold()
        ]

    def by_trainer(self, trainer_id: int) -> list[Client]:
        stmt = (
            select(Client)
            .join(Booking, Booking.client_id == Client.id)
            .join(TrainingSession, TrainingSession.id == Booking.session_id)
            .where(TrainingSession.trainer_id == trainer_id, Booking.status != "cancelled")
            .distinct()
            .order_by(Client.full_name)
        )
        return list(self.session.scalars(stmt))


class TrainerRepository(BaseRepository[Trainer]):
    model = Trainer

    def all(self, include_inactive: bool = True) -> list[Trainer]:
        criteria = [] if include_inactive else [Trainer.is_active.is_(True)]
        return self.list(*criteria, order_by=Trainer.full_name)


class HallRepository(BaseRepository[Hall]):
    model = Hall


class TariffRepository(BaseRepository[TariffPlan]):
    model = TariffPlan


class MembershipRepository(BaseRepository[Membership]):
    model = Membership

    def find(self, status: str | None = None, client_id: int | None = None) -> list[Membership]:
        criteria = []
        if status:
            criteria.append(Membership.status == status)
        if client_id:
            criteria.append(Membership.client_id == client_id)
        return self.list(*criteria, order_by=[Membership.start_date.desc(), Membership.id.desc()])

    def by_statuses(self, statuses: tuple[str, ...]) -> list[Membership]:
        return self.list(Membership.status.in_(statuses))

    def expiring_between(self, date_from: date, date_to: date) -> list[Membership]:
        return self.list(
            Membership.status == "active",
            Membership.end_date >= date_from,
            Membership.end_date <= date_to,
            order_by=Membership.end_date,
        )

    def expired_since(self, since: date) -> list[Membership]:
        return self.list(Membership.status == "expired", Membership.end_date >= since)


class VisitRepository(BaseRepository[Visit]):
    model = Visit

    def open_for_client(self, client_id: int) -> Visit | None:
        return self.session.scalar(
            select(Visit).where(Visit.client_id == client_id, Visit.check_out_at.is_(None))
        )

    def on_day(self, day: date | None = None, client_id: int | None = None) -> list[Visit]:
        criteria = []
        if day is not None:
            start, end = day_bounds(day)
            criteria += [Visit.check_in_at >= start, Visit.check_in_at < end]
        if client_id:
            criteria.append(Visit.client_id == client_id)
        return self.list(*criteria, order_by=Visit.check_in_at.desc())

    def between(self, dt_from: datetime, dt_to: datetime) -> list[Visit]:
        return self.list(Visit.check_in_at >= dt_from, Visit.check_in_at < dt_to)

    def count_on(self, day: date) -> int:
        start, end = day_bounds(day)
        return self.count(Visit.check_in_at >= start, Visit.check_in_at < end)

    def count_inside(self) -> int:
        return self.count(Visit.check_out_at.is_(None))


class SessionRepository(BaseRepository[TrainingSession]):
    model = TrainingSession

    def find(
        self,
        date_from: date | None = None,
        date_to: date | None = None,
        trainer_id: int | None = None,
        hall_id: int | None = None,
        kind: str | None = None,
    ) -> list[TrainingSession]:
        criteria = []
        if date_from:
            criteria.append(TrainingSession.start_at >= day_bounds(date_from)[0])
        if date_to:
            criteria.append(TrainingSession.start_at < day_bounds(date_to)[1])
        if trainer_id:
            criteria.append(TrainingSession.trainer_id == trainer_id)
        if hall_id:
            criteria.append(TrainingSession.hall_id == hall_id)
        if kind:
            criteria.append(TrainingSession.kind == kind)
        return self.list(*criteria, order_by=TrainingSession.start_at)

    def overlapping(
        self,
        start: datetime,
        end: datetime,
        *,
        hall_id: int | None = None,
        trainer_id: int | None = None,
        exclude_id: int | None = None,
    ) -> list[TrainingSession]:
        criteria = [
            TrainingSession.status != "cancelled",
            TrainingSession.start_at < end,
            TrainingSession.end_at > start,
        ]
        if hall_id is not None:
            criteria.append(TrainingSession.hall_id == hall_id)
        if trainer_id is not None:
            criteria.append(TrainingSession.trainer_id == trainer_id)
        if exclude_id is not None:
            criteria.append(TrainingSession.id != exclude_id)
        return self.list(*criteria)

    def upcoming(self, after: datetime, limit: int = 8) -> list[TrainingSession]:
        stmt = (
            select(TrainingSession)
            .where(TrainingSession.status == "scheduled", TrainingSession.start_at >= after)
            .order_by(TrainingSession.start_at)
            .limit(limit)
        )
        return list(self.session.scalars(stmt))

    def held_between(self, dt_from: datetime, dt_to: datetime) -> list[TrainingSession]:
        return self.list(
            TrainingSession.status != "cancelled",
            TrainingSession.start_at >= dt_from,
            TrainingSession.start_at < dt_to,
        )

    def finished_but_scheduled(self, moment: datetime) -> list[TrainingSession]:
        return self.list(TrainingSession.status == "scheduled", TrainingSession.end_at <= moment)


class BookingRepository(BaseRepository[Booking]):
    model = Booking

    def active_for(self, session_id: int, client_id: int) -> Booking | None:
        return self.session.scalar(
            select(Booking).where(
                Booking.session_id == session_id,
                Booking.client_id == client_id,
                Booking.status != "cancelled",
            )
        )

    def for_client(self, client_id: int) -> list[Booking]:
        stmt = (
            select(Booking)
            .join(TrainingSession, TrainingSession.id == Booking.session_id)
            .where(Booking.client_id == client_id)
            .order_by(TrainingSession.start_at.desc())
        )
        return list(self.session.scalars(stmt))

    def for_session(self, session_id: int) -> list[Booking]:
        return self.list(Booking.session_id == session_id, order_by=Booking.created_at)

    def for_sessions_between(self, dt_from: datetime, dt_to: datetime) -> list[Booking]:
        stmt = (
            select(Booking)
            .join(TrainingSession, TrainingSession.id == Booking.session_id)
            .where(
                Booking.status != "cancelled",
                TrainingSession.start_at >= dt_from,
                TrainingSession.start_at < dt_to,
            )
        )
        return list(self.session.scalars(stmt))


class PaymentRepository(BaseRepository[Payment]):
    model = Payment

    def between(self, dt_from: datetime | None = None, dt_to: datetime | None = None) -> list[Payment]:
        criteria = []
        if dt_from:
            criteria.append(Payment.paid_at >= dt_from)
        if dt_to:
            criteria.append(Payment.paid_at < dt_to)
        return self.list(*criteria, order_by=Payment.paid_at.desc())

    def total_between(self, dt_from: datetime, dt_to: datetime) -> float:
        stmt = select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.paid_at >= dt_from, Payment.paid_at < dt_to
        )
        return float(self.session.scalar(stmt) or 0)


class NotificationRepository(BaseRepository[Notification]):
    model = Notification

    def for_client(self, client_id: int | None = None) -> list[Notification]:
        criteria = [Notification.client_id == client_id] if client_id else []
        return self.list(*criteria, order_by=[Notification.created_at.desc(), Notification.id.desc()])

    def exists_for(self, membership_id: int, kind: str) -> bool:
        return self.count(Notification.membership_id == membership_id, Notification.kind == kind) > 0


class SettingRepository(BaseRepository[Setting]):
    """Key/value storage; values are JSON-encoded."""

    model = Setting

    def get_all(self) -> dict:
        return {s.key: json.loads(s.value) for s in self.list()}

    def set(self, key: str, value) -> None:
        row = self.get(key)
        encoded = json.dumps(value, ensure_ascii=False)
        if row is None:
            self.session.add(Setting(key=key, value=encoded))
        else:
            row.value = encoded
        self.session.flush()

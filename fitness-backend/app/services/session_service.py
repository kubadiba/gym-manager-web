"""Training sessions: scheduling with conflict checks, cancellation (publishes SessionCancelled)."""
from __future__ import annotations

from datetime import date

from app.core import clock
from app.core.events import EventBus
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.domain.events import SessionCancelled
from app.domain.scheduling import ScheduleValidator, SessionDraft
from app.models import Booking, TrainingSession, User
from app.models.user import ROLE_ADMIN
from app.repositories import UnitOfWork
from app.schemas.activity import SessionIn, SessionUpdate


class SessionService:
    def __init__(self, uow: UnitOfWork, bus: EventBus | None = None):
        self.uow = uow
        self.validator = ScheduleValidator(uow)
        self.bus = bus or EventBus.instance()

    def complete_finished(self) -> None:
        """Sessions whose end time has passed become 'completed'."""
        finished = self.uow.sessions.finished_but_scheduled(clock.now())
        for s in finished:
            s.status = "completed"
        if finished:
            self.uow.commit()

    def list(
        self,
        date_from: date | None = None,
        date_to: date | None = None,
        trainer_id: int | None = None,
        hall_id: int | None = None,
        kind: str | None = None,
    ) -> list[TrainingSession]:
        self.complete_finished()
        return self.uow.sessions.find(date_from, date_to, trainer_id, hall_id, kind)

    def get(self, session_id: int) -> TrainingSession:
        session = self.uow.sessions.get(session_id)
        if session is None:
            raise NotFoundError("Заняття не знайдено")
        return session

    def _draft(self, values: dict) -> SessionDraft:
        trainer = self.uow.trainers.get(values["trainer_id"])
        if trainer is None:
            raise NotFoundError("Тренера не знайдено")
        hall = self.uow.halls.get(values["hall_id"])
        if hall is None:
            raise NotFoundError("Зал не знайдено")
        capacity = 1 if values["kind"] == "individual" else values["capacity"]
        return SessionDraft(
            title=values["title"].strip(),
            kind=values["kind"],
            trainer=trainer,
            hall=hall,
            start_at=values["start_at"],
            end_at=values["end_at"],
            capacity=capacity,
            price=values["price"],
        )

    @staticmethod
    def _apply(session: TrainingSession, d: SessionDraft) -> None:
        session.title, session.kind = d.title, d.kind
        session.trainer_id, session.hall_id = d.trainer.id, d.hall.id
        session.trainer, session.hall = d.trainer, d.hall
        session.start_at, session.end_at = d.start_at, d.end_at
        session.capacity, session.price = d.capacity, d.price

    def create(self, data: SessionIn) -> TrainingSession:
        draft = self._draft(data.model_dump())
        if draft.start_at < clock.now():
            raise ConflictError("Неможливо створити заняття в минулому")
        self.validator.validate(draft)
        session = TrainingSession(status="scheduled")
        self._apply(session, draft)
        self.uow.sessions.add(session)
        self.uow.commit()
        return session

    def update(self, session_id: int, data: SessionUpdate) -> TrainingSession:
        session = self.get(session_id)
        if session.status != "scheduled":
            raise ConflictError("Редагувати можна лише заплановане заняття")
        values = {
            "title": session.title, "kind": session.kind, "trainer_id": session.trainer_id,
            "hall_id": session.hall_id, "start_at": session.start_at, "end_at": session.end_at,
            "capacity": session.capacity, "price": session.price,
        }
        values.update({k: v for k, v in data.model_dump(exclude_unset=True).items() if v is not None})
        draft = self._draft(values)
        if draft.capacity < session.booked_count:
            raise ConflictError(
                f"Місткість не може бути меншою за кількість записаних клієнтів ({session.booked_count})"
            )
        self.validator.validate(draft, exclude_id=session.id)
        self._apply(session, draft)
        self.uow.commit()
        return session

    def cancel(self, session_id: int) -> TrainingSession:
        session = self.get(session_id)
        if session.status == "cancelled":
            raise ConflictError("Заняття вже скасовано")
        if session.status == "completed" or session.end_at <= clock.now():
            raise ConflictError("Неможливо скасувати заняття, яке вже відбулося")
        session.status = "cancelled"
        affected: list[int] = []
        for booking in session.bookings:
            if booking.status == "booked":
                booking.status = "cancelled"
                affected.append(booking.client_id)
        self.uow.commit()
        if affected:
            self.bus.publish(SessionCancelled(
                session_id=session.id, title=session.title, start_at=session.start_at, client_ids=tuple(affected)
            ))
        return session

    def bookings(self, session_id: int, user: User) -> list[Booking]:
        session = self.get(session_id)
        self.ensure_admin_or_session_trainer(session, user)
        return self.uow.bookings.for_session(session_id)

    @staticmethod
    def ensure_admin_or_session_trainer(session: TrainingSession, user: User) -> None:
        if user.role == ROLE_ADMIN:
            return
        if user.trainer_id is not None and user.trainer_id == session.trainer_id:
            return
        raise ForbiddenError("Доступно лише адміністратору або тренеру цього заняття")

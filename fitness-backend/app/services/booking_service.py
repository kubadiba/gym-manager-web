"""Booking clients onto sessions: capacity, duplicates, membership requirement, payments."""
from __future__ import annotations

from app.core import clock
from app.core.events import EventBus
from app.core.exceptions import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.domain.events import BookingCreated
from app.models import Booking, Client, Payment, TrainingSession, User
from app.models.user import ROLE_ADMIN, ROLE_CLIENT
from app.repositories import UnitOfWork
from app.services.session_service import SessionService


class BookingService:
    def __init__(self, uow: UnitOfWork, sessions: SessionService, bus: EventBus | None = None):
        self.uow = uow
        self.sessions = sessions
        self.bus = bus or EventBus.instance()

    def get(self, booking_id: int) -> Booking:
        booking = self.uow.bookings.get(booking_id)
        if booking is None:
            raise NotFoundError("Запис не знайдено")
        return booking

    def _resolve_client(self, user: User, client_id: int | None) -> Client:
        if user.role == ROLE_CLIENT:
            if user.client_id is None:
                raise NotFoundError("Профіль клієнта не знайдено")
            client_id = user.client_id
        elif user.role == ROLE_ADMIN:
            if client_id is None:
                raise BadRequestError("Вкажіть клієнта для запису")
        else:
            raise ForbiddenError("Записувати клієнтів на заняття може лише адміністратор або сам клієнт")
        client = self.uow.clients.get(client_id)
        if client is None:
            raise NotFoundError("Клієнта не знайдено")
        return client

    @staticmethod
    def _has_membership_for(client: Client, session: TrainingSession) -> bool:
        day = session.start_at.date()
        return any(
            m.status == "active" and m.start_date <= day <= m.end_date and m.policy.has_visits(m)
            for m in client.memberships
        )

    def book(self, session_id: int, user: User, client_id: int | None = None) -> Booking:
        session = self.sessions.get(session_id)
        client = self._resolve_client(user, client_id)

        if session.status == "cancelled":
            raise ConflictError("Заняття скасовано — запис неможливий")
        if session.status == "completed" or session.start_at <= clock.now():
            raise ConflictError("Запис неможливий: заняття вже розпочалося або відбулося")
        if self.uow.bookings.active_for(session.id, client.id):
            raise ConflictError("Клієнт уже записаний на це заняття")
        if session.booked_count >= session.capacity:
            raise ConflictError("На заняття немає вільних місць")
        if session.kind == "group" and not self._has_membership_for(client, session):
            raise ConflictError("Для запису на групове заняття потрібен активний абонемент")

        booking = self.uow.bookings.add(Booking(session=session, client=client, status="booked", created_at=clock.now()))
        if session.kind == "individual" and session.price > 0:
            self.uow.payments.add(Payment(
                client_id=client.id,
                booking_id=booking.id,
                amount=session.price,
                method="online" if user.role == ROLE_CLIENT else "cash",
                purpose=f"Індивідуальне заняття «{session.title}» {session.start_at:%d.%m.%Y %H:%M}",
                paid_at=clock.now(),
            ))
        self.uow.commit()
        self.bus.publish(BookingCreated(
            booking_id=booking.id,
            client_id=client.id,
            session_title=session.title,
            start_at=session.start_at,
            hall_name=session.hall_name,
        ))
        return booking

    def cancel(self, booking_id: int, user: User) -> Booking:
        booking = self.get(booking_id)
        if user.role == ROLE_CLIENT:
            if booking.client_id != user.client_id:
                raise ForbiddenError("Можна скасувати лише власний запис")
        elif user.role != ROLE_ADMIN:
            raise ForbiddenError("Недостатньо прав для скасування запису")
        if booking.status == "cancelled":
            raise ConflictError("Запис уже скасовано")
        if booking.status != "booked" or booking.session.start_at <= clock.now():
            raise ConflictError("Неможливо скасувати запис на заняття, яке вже розпочалося або відбулося")
        booking.status = "cancelled"
        self.uow.commit()
        return booking

    def mark_attendance(self, booking_id: int, status: str, user: User) -> Booking:
        booking = self.get(booking_id)
        self.sessions.ensure_admin_or_session_trainer(booking.session, user)
        if booking.status == "cancelled":
            raise ConflictError("Запис скасовано — відмітка відвідування неможлива")
        if booking.session.status == "cancelled":
            raise ConflictError("Заняття скасовано — відмітка відвідування неможлива")
        booking.status = status
        self.uow.commit()
        return booking

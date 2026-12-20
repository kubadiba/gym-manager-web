"""Notifications: listing, marking as read and the membership expiry check.

The expiry check only *detects* situations and publishes events (MembershipExpiringSoon,
MembershipExpired); creating and delivering messages is the job of the observers
(Observer pattern), so detection and delivery evolve independently.
"""
from __future__ import annotations

from datetime import timedelta

from app.core import clock
from app.core.events import EventBus
from app.core.exceptions import NotFoundError
from app.domain.club_settings import load_settings
from app.domain.events import DomainEvent, MembershipExpired, MembershipExpiringSoon
from app.models import Notification
from app.repositories import UnitOfWork
from app.services.membership_service import MembershipService

# Memberships that expired up to this many days ago still get an "expired" notice
# (covers server downtime); older ones are considered already handled.
EXPIRED_LOOKBACK_DAYS = 7


class NotificationService:
    def __init__(self, uow: UnitOfWork, memberships: MembershipService, bus: EventBus | None = None):
        self.uow = uow
        self.memberships = memberships
        self.bus = bus or EventBus.instance()

    def list(self, client_id: int | None = None) -> list[Notification]:
        return self.uow.notifications.for_client(client_id)

    def mark_read(self, notification_id: int, client_id: int) -> Notification:
        n = self.uow.notifications.get(notification_id)
        if n is None or n.client_id != client_id:
            raise NotFoundError("Повідомлення не знайдено")
        n.is_read = True
        self.uow.commit()
        return n

    def run_expiry_check(self) -> int:
        """Notify about memberships ending within ``notify_days_before`` days and just expired ones.

        A membership never gets two notifications of the same kind. Returns number of created
        notification records (one per delivery channel).
        """
        before = self.uow.notifications.count()
        today = clock.today()
        days_before = int(load_settings(self.uow.settings)["notify_days_before"])

        self.memberships.refresh_statuses()  # commits status changes before events are published

        events: list[DomainEvent] = []
        for m in self.uow.memberships.expiring_between(today, today + timedelta(days=days_before)):
            if not self.uow.notifications.exists_for(m.id, "membership_expiring"):
                events.append(MembershipExpiringSoon(
                    membership_id=m.id, client_id=m.client_id, tariff_name=m.tariff_name,
                    end_date=m.end_date, days_left=m.days_left,
                ))
        for m in self.uow.memberships.expired_since(today - timedelta(days=EXPIRED_LOOKBACK_DAYS)):
            if not self.uow.notifications.exists_for(m.id, "membership_expired"):
                events.append(MembershipExpired(
                    membership_id=m.id, client_id=m.client_id, tariff_name=m.tariff_name, end_date=m.end_date,
                ))
        self.uow.commit()

        for event in events:
            self.bus.publish(event)

        self.uow.expire_all()
        return self.uow.notifications.count() - before

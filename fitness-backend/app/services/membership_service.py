"""Memberships: purchase (Factory + Strategy), freeze/unfreeze/cancel, status maintenance.

Cooperation of patterns: ``MembershipFactory`` (Factory Method) builds the membership and
initialises it through a ``MembershipPolicy`` (Strategy); after the transaction is committed
the service publishes ``MembershipPurchased`` to the ``EventBus`` (Observer, Singleton), whose
``NotificationObserver`` delivers a message through channel strategies/adapters.
"""
from __future__ import annotations

from datetime import date, timedelta

from app.core import clock
from app.core.events import EventBus
from app.core.exceptions import ConflictError, NotFoundError
from app.domain.events import MembershipPurchased
from app.domain.membership.factory import MembershipFactory
from app.models import Membership, Payment
from app.repositories import UnitOfWork


class MembershipService:
    def __init__(self, uow: UnitOfWork, factory: MembershipFactory | None = None, bus: EventBus | None = None):
        self.uow = uow
        self.factory = factory or MembershipFactory()
        self.bus = bus or EventBus.instance()

    # --- queries ------------------------------------------------------------------------------
    def list(self, status: str | None = None, client_id: int | None = None) -> list[Membership]:
        self.refresh_statuses()
        return self.uow.memberships.find(status=status, client_id=client_id)

    def get(self, membership_id: int) -> Membership:
        membership = self.uow.memberships.get(membership_id)
        if membership is None:
            raise NotFoundError("Абонемент не знайдено")
        return membership

    # --- commands -----------------------------------------------------------------------------
    def purchase(
        self,
        client_id: int,
        tariff_plan_id: int,
        start_date: date | None = None,
        method: str = "cash",
    ) -> Membership:
        client = self.uow.clients.get(client_id)
        if client is None:
            raise NotFoundError("Клієнта не знайдено")
        tariff = self.uow.tariffs.get(tariff_plan_id)
        if tariff is None:
            raise NotFoundError("Тарифний план не знайдено")
        start = start_date or clock.today()
        if start < clock.today() - timedelta(days=31):
            raise ConflictError("Дата початку абонемента не може бути більш ніж на місяць у минулому")

        membership = self.uow.memberships.add(self.factory.create(client, tariff, start))
        self.uow.payments.add(Payment(
            client_id=client.id,
            membership_id=membership.id,
            amount=membership.price_paid,
            method=method,
            purpose=f"Абонемент «{tariff.name}»",
            paid_at=clock.now(),
        ))
        self.uow.commit()

        self.bus.publish(MembershipPurchased(
            membership_id=membership.id,
            client_id=client.id,
            tariff_name=tariff.name,
            start_date=membership.start_date,
            end_date=membership.end_date,
            amount=membership.price_paid,
        ))
        self.uow.refresh(membership)
        return membership

    def freeze(self, membership_id: int, days: int) -> Membership:
        """Freezing pauses the membership and extends its end date by the frozen days."""
        membership = self.get(membership_id)
        if membership.status != "active":
            raise ConflictError("Заморозити можна лише активний абонемент")
        today = clock.today()
        if membership.end_date < today:
            raise ConflictError("Термін дії абонемента вже закінчився")
        if self.uow.visits.open_for_client(membership.client_id):
            raise ConflictError("Неможливо заморозити абонемент, поки клієнт перебуває в клубі")
        membership.status = "frozen"
        membership.frozen_until = today + timedelta(days=days - 1)
        membership.end_date = membership.end_date + timedelta(days=days)
        self.uow.commit()
        return membership

    def unfreeze(self, membership_id: int) -> Membership:
        membership = self.get(membership_id)
        if membership.status != "frozen":
            raise ConflictError("Абонемент не заморожено")
        today = clock.today()
        if membership.frozen_until and membership.frozen_until >= today:
            unused = (membership.frozen_until - today).days + 1
            membership.end_date = membership.end_date - timedelta(days=unused)
        membership.status = "active"
        membership.frozen_until = None
        if membership.end_date < today:
            membership.status = "expired"
        self.uow.commit()
        return membership

    def cancel(self, membership_id: int) -> Membership:
        membership = self.get(membership_id)
        if membership.status not in ("active", "frozen"):
            raise ConflictError("Скасувати можна лише активний або заморожений абонемент")
        membership.status = "cancelled"
        membership.frozen_until = None
        self.uow.commit()
        return membership

    # --- maintenance --------------------------------------------------------------------------
    def refresh_statuses(self) -> list[Membership]:
        """Auto-update statuses: finish freezes that ended, expire overdue/exhausted memberships.

        Returns memberships that became expired during this call.
        """
        today = clock.today()
        changed = False
        expired: list[Membership] = []
        for m in self.uow.memberships.by_statuses(("active", "frozen")):
            if m.status == "frozen" and m.frozen_until is not None and m.frozen_until < today:
                m.status, m.frozen_until = "active", None
                changed = True
            if m.status == "active" and (m.end_date < today or m.policy.is_exhausted(m)):
                m.status = "expired"
                expired.append(m)
                changed = True
        if changed:
            self.uow.commit()
        return expired

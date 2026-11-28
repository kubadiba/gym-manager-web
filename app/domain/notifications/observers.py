"""Concrete observers of domain events.

Pattern: Observer — ``NotificationObserver`` and ``AuditLogObserver`` subscribe to the
``EventBus``. ``NotificationObserver`` turns an event into a message and delivers it through
the channel strategies (Strategy) — some of which are Adapters to external gateways.
"""
from __future__ import annotations

import logging
from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.core.events import EventBus
from app.domain import events as ev
from app.domain.club_settings import load_settings
from app.domain.notifications.adapters import (
    EmailAdapter,
    FakeSmsGatewayClient,
    FakeSmtpClient,
    SmsGatewayAdapter,
)
from app.domain.notifications.channels import ChannelRegistry, InAppChannel, Recipient
from app.models import Client, Notification
from app.repositories.repositories import SettingRepository

log = logging.getLogger("fitness.audit")


@dataclass(frozen=True)
class OutgoingMessage:
    client_id: int
    kind: str
    subject: str
    text: str
    membership_id: int | None = None


def _d(value) -> str:
    return value.strftime("%d.%m.%Y")


def _dt(value) -> str:
    return value.strftime("%d.%m.%Y о %H:%M")


class MessageComposer:
    """Builds Ukrainian texts for each event type (GRASP Pure Fabrication / High Cohesion)."""

    def compose(self, event: object) -> list[OutgoingMessage]:
        handler: Callable | None = getattr(self, f"_{type(event).__name__}", None)
        return handler(event) if handler else []

    def _MembershipPurchased(self, e: ev.MembershipPurchased):
        return [OutgoingMessage(
            e.client_id, "info", "Абонемент оформлено",
            f"Абонемент «{e.tariff_name}» успішно оформлено. Діє з {_d(e.start_date)} до {_d(e.end_date)}. "
            f"Сума оплати: {e.amount:.2f} грн.",
            e.membership_id,
        )]

    def _MembershipExpiringSoon(self, e: ev.MembershipExpiringSoon):
        delta = (e.end_date - e.occurred_at.date()).days
        when = "сьогодні" if delta <= 0 else "завтра" if delta == 1 else f"через {delta} дн."
        return [OutgoingMessage(
            e.client_id, "membership_expiring", "Термін дії абонемента закінчується",
            f"Термін дії вашого абонемента «{e.tariff_name}» закінчується {when} ({_d(e.end_date)}). "
            f"Продовжте абонемент на рецепції або онлайн, щоб не переривати тренування.",
            e.membership_id,
        )]

    def _MembershipExpired(self, e: ev.MembershipExpired):
        return [OutgoingMessage(
            e.client_id, "membership_expired", "Абонемент завершився",
            f"Дію вашого абонемента «{e.tariff_name}» завершено ({_d(e.end_date)}). "
            f"Оформіть новий абонемент, щоб продовжити відвідування клубу.",
            e.membership_id,
        )]

    def _SessionCancelled(self, e: ev.SessionCancelled):
        return [
            OutgoingMessage(
                cid, "info", "Заняття скасовано",
                f"Заняття «{e.title}» {_dt(e.start_at)} скасовано. Просимо вибачення за незручності.",
            )
            for cid in e.client_ids
        ]

    def _BookingCreated(self, e: ev.BookingCreated):
        return [OutgoingMessage(
            e.client_id, "booking", "Запис на заняття",
            f"Ви записані на заняття «{e.session_title}» {_dt(e.start_at)} ({e.hall_name}).",
        )]


class NotificationObserver:
    """Stores notifications for every enabled channel and delivers them via channel strategies.

    Uses its own short DB session (``session_factory``), because events are published after the
    business transaction has been committed.
    """

    def __init__(
        self,
        session_factory: Callable[[], Session],
        registry: ChannelRegistry,
        composer: MessageComposer | None = None,
    ):
        self._session_factory = session_factory
        self._registry = registry
        self._composer = composer or MessageComposer()

    def handle(self, event: object) -> None:
        messages = self._composer.compose(event)
        if not messages:
            return
        with self._session_factory() as db:
            settings = load_settings(SettingRepository(db))
            channels = self._registry.resolve(settings["notification_channels"])
            for msg in messages:
                client = db.get(Client, msg.client_id)
                if client is None:
                    continue
                recipient = Recipient(client.id, client.full_name, client.email, client.phone)
                for channel in channels:
                    if channel.send(recipient, msg.subject, msg.text):
                        db.add(Notification(
                            client_id=client.id,
                            membership_id=msg.membership_id,
                            kind=msg.kind,
                            message=msg.text,
                            channel=channel.name,
                        ))
            db.commit()


class AuditLogObserver:
    """Writes every domain event to the application log (audit trail)."""

    def handle(self, event: object) -> None:
        log.info("EVENT %s %s", type(event).__name__, event)


def build_channel_registry() -> ChannelRegistry:
    return ChannelRegistry([
        InAppChannel(),
        EmailAdapter(FakeSmtpClient()),
        SmsGatewayAdapter(FakeSmsGatewayClient()),
    ])


def register_observers(bus: EventBus, session_factory: Callable[[], Session]) -> None:
    """Composition of observers; called once at application startup (and by seed/tests)."""
    bus.clear()
    notifier = NotificationObserver(session_factory, build_channel_registry())
    for event_type in (
        ev.MembershipPurchased,
        ev.MembershipExpiringSoon,
        ev.MembershipExpired,
        ev.SessionCancelled,
        ev.BookingCreated,
    ):
        bus.subscribe(event_type, notifier)
    bus.subscribe(ev.DomainEvent, AuditLogObserver())

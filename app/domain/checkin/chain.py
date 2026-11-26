"""Check-in validation.

Pattern: Chain of Responsibility — every rule of admitting a client into the club is a separate
handler (client exists → has a membership → membership is valid today and not frozen → visits
left → not already inside). Each handler either rejects the request with a Ukrainian reason
or passes the context to the next one. Rules can be added/reordered in ``build_check_in_chain``
without touching the others (SOLID SRP + OCP).
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import date

from app.core.exceptions import ConflictError
from app.models import Client, Membership
from app.repositories import UnitOfWork


class CheckInRejected(ConflictError):
    """Raised by a handler; mapped to HTTP 409 with the reason in ``detail``."""


@dataclass
class CheckInContext:
    client_id: int
    today: date
    uow: UnitOfWork
    client: Client | None = None
    membership: Membership | None = None


def _d(value: date) -> str:
    return value.strftime("%d.%m.%Y")


class CheckInHandler(ABC):
    def __init__(self) -> None:
        self._next: CheckInHandler | None = None

    def set_next(self, handler: CheckInHandler) -> CheckInHandler:
        self._next = handler
        return handler

    def handle(self, ctx: CheckInContext) -> CheckInContext:
        self.check(ctx)
        return self._next.handle(ctx) if self._next else ctx

    @abstractmethod
    def check(self, ctx: CheckInContext) -> None: ...


class ClientExistsHandler(CheckInHandler):
    def check(self, ctx: CheckInContext) -> None:
        ctx.client = ctx.uow.clients.get(ctx.client_id)
        if ctx.client is None:
            raise CheckInRejected("Клієнта не знайдено")


class HasActiveMembershipHandler(CheckInHandler):
    """Selects the membership to use: a usable one (unlimited preferred), else the current one."""

    def check(self, ctx: CheckInContext) -> None:
        client = ctx.client
        candidates = [m for m in client.memberships if m.status in ("active", "frozen")]
        if not candidates:
            if client.memberships:
                last = max(client.memberships, key=lambda m: (m.end_date, m.id))
                if last.status == "cancelled":
                    raise CheckInRejected("Абонемент клієнта скасовано — потрібно оформити новий")
                if last.policy.is_exhausted(last):
                    raise CheckInRejected("Усі відвідування за абонементом використано — потрібно оформити новий")
                raise CheckInRejected(f"Термін дії абонемента закінчився {_d(last.end_date)}")
            raise CheckInRejected("У клієнта немає активного абонемента")
        usable = [m for m in candidates if m.policy.can_visit(m, ctx.today)[0]]
        if usable:
            ctx.membership = min(usable, key=lambda m: (m.visits_left is not None, m.end_date))
        else:
            ctx.membership = client.active_membership


class MembershipValidHandler(CheckInHandler):
    """Not frozen, already started and not expired."""

    def check(self, ctx: CheckInContext) -> None:
        m = ctx.membership
        if m.status == "frozen":
            until = f" до {_d(m.frozen_until)}" if m.frozen_until else ""
            raise CheckInRejected(f"Абонемент заморожено{until}")
        if m.start_date > ctx.today:
            raise CheckInRejected(f"Абонемент ще не почав діяти (початок {_d(m.start_date)})")
        if m.end_date < ctx.today:
            raise CheckInRejected(f"Термін дії абонемента закінчився {_d(m.end_date)}")


class VisitsLeftHandler(CheckInHandler):
    def check(self, ctx: CheckInContext) -> None:
        m = ctx.membership
        if not m.policy.has_visits(m):
            raise CheckInRejected("На абонементі не залишилось відвідувань")


class NotAlreadyInsideHandler(CheckInHandler):
    def check(self, ctx: CheckInContext) -> None:
        open_visit = ctx.uow.visits.open_for_client(ctx.client.id)
        if open_visit is not None:
            raise CheckInRejected(
                f"Клієнт уже перебуває в клубі (вхід о {open_visit.check_in_at.strftime('%H:%M')})"
            )


def build_check_in_chain() -> CheckInHandler:
    head = ClientExistsHandler()
    (
        head.set_next(HasActiveMembershipHandler())
        .set_next(MembershipValidHandler())
        .set_next(VisitsLeftHandler())
        .set_next(NotAlreadyInsideHandler())
    )
    return head

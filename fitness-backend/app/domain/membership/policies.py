"""Membership rules per tariff kind.

Pattern: Strategy — every membership kind has its own algorithm for computing the end date,
initial visit balance, whether a visit is allowed, how a visit is consumed and how many days
are left. ``Membership`` (context) delegates to the policy returned by ``policy_for``; services
never branch on ``kind`` themselves, so adding a new kind = adding a new policy (SOLID OCP,
GRASP Polymorphism).
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import date, timedelta
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.models import Membership, TariffPlan


class MembershipPolicy(ABC):
    code: str = "base"

    # --- creation -------------------------------------------------------------------------
    def compute_end_date(self, start: date, tariff: TariffPlan) -> date:
        """End date is inclusive: a 30-day membership started on the 1st ends on the 30th."""
        return start + timedelta(days=max(tariff.duration_days or 1, 1) - 1)

    @abstractmethod
    def initial_visits(self, tariff: TariffPlan) -> int | None: ...

    def initialize(self, membership: Membership, tariff: TariffPlan, start: date) -> None:
        membership.start_date = start
        membership.end_date = self.compute_end_date(start, tariff)
        membership.visits_left = self.initial_visits(tariff)

    # --- usage ----------------------------------------------------------------------------
    def is_valid_on(self, membership: Membership, day: date) -> bool:
        return membership.start_date <= day <= membership.end_date

    def has_visits(self, membership: Membership) -> bool:
        return True

    def can_visit(self, membership: Membership, day: date) -> tuple[bool, str | None]:
        if membership.status == "frozen":
            return False, "Абонемент заморожено"
        if membership.status != "active":
            return False, "Абонемент неактивний"
        if not self.is_valid_on(membership, day):
            return False, "Абонемент не діє в цей день"
        if not self.has_visits(membership):
            return False, "На абонементі не залишилось відвідувань"
        return True, None

    def consume_visit(self, membership: Membership) -> None:
        """Called on check-in. Time-based memberships are unlimited — nothing to consume."""

    def is_exhausted(self, membership: Membership) -> bool:
        return False

    def days_left(self, membership: Membership, today: date) -> int:
        if membership.status in ("expired", "cancelled") or membership.end_date < today:
            return 0
        start = max(today, membership.start_date)
        return (membership.end_date - start).days + 1


class TimeBasedPolicy(MembershipPolicy):
    """Monthly / yearly / custom-by-time: unlimited visits within the validity period."""

    code = "time_based"

    def initial_visits(self, tariff: TariffPlan) -> int | None:
        return None


class VisitPackPolicy(MembershipPolicy):
    """N visits that must be used within duration_days."""

    code = "visit_pack"

    def initial_visits(self, tariff: TariffPlan) -> int | None:
        return int(tariff.visits_limit or 1)

    def has_visits(self, membership: Membership) -> bool:
        return (membership.visits_left or 0) > 0

    def consume_visit(self, membership: Membership) -> None:
        if not self.has_visits(membership):
            raise ValueError("No visits left")
        membership.visits_left = (membership.visits_left or 0) - 1

    def is_exhausted(self, membership: Membership) -> bool:
        return (membership.visits_left or 0) <= 0


class SingleVisitPolicy(VisitPackPolicy):
    """One visit, valid on the purchase day (or duration_days if the tariff sets more)."""

    code = "single"

    def initial_visits(self, tariff: TariffPlan) -> int | None:
        return 1


_TIME_BASED = TimeBasedPolicy()
_VISIT_PACK = VisitPackPolicy()
_SINGLE = SingleVisitPolicy()

_POLICIES: dict[str, MembershipPolicy] = {
    "single": _SINGLE,
    "visit_pack": _VISIT_PACK,
    "monthly": _TIME_BASED,
    "yearly": _TIME_BASED,
}


def policy_for(kind: str, has_visit_limit: bool = False) -> MembershipPolicy:
    """Pick the strategy. ``custom`` tariffs behave as a visit pack when they define a visit limit."""
    if kind == "custom":
        return _VISIT_PACK if has_visit_limit else _TIME_BASED
    return _POLICIES.get(kind, _TIME_BASED)

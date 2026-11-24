"""Creation of memberships from tariff plans.

Pattern: Factory Method — ``MembershipFactory.create`` is the single place that knows how to
build a correctly initialised ``Membership`` for any tariff kind. Each kind is registered with
a creator (factory method) that selects the proper policy (Strategy) and lets it initialise
dates and the visit balance. Callers (``MembershipService``, seed) never instantiate
``Membership`` directly — GRASP Creator: the factory has the initialising data (tariff + client).
"""
from __future__ import annotations

from collections.abc import Callable
from datetime import date

from app.core.exceptions import ConflictError
from app.domain.membership.policies import MembershipPolicy, policy_for
from app.models import Client, Membership, TariffPlan

PolicyCreator = Callable[[TariffPlan], MembershipPolicy]


class MembershipFactory:
    def __init__(self) -> None:
        self._creators: dict[str, PolicyCreator] = {
            "single": lambda t: policy_for("single"),
            "visit_pack": lambda t: policy_for("visit_pack"),
            "monthly": lambda t: policy_for("monthly"),
            "yearly": lambda t: policy_for("yearly"),
            "custom": lambda t: policy_for("custom", has_visit_limit=t.visits_limit is not None),
        }

    def register(self, kind: str, creator: PolicyCreator) -> None:
        """Extension point: new tariff kinds plug in without modifying the factory (OCP)."""
        self._creators[kind] = creator

    def policy_for_tariff(self, tariff: TariffPlan) -> MembershipPolicy:
        creator = self._creators.get(tariff.kind)
        if creator is None:
            raise ConflictError(f"Невідомий вид тарифу: {tariff.kind}")
        return creator(tariff)

    def create(
        self,
        client: Client,
        tariff: TariffPlan,
        start_date: date,
        price_paid: float | None = None,
    ) -> Membership:
        if not tariff.is_active:
            raise ConflictError("Тарифний план неактивний — оформлення абонемента неможливе")
        policy = self.policy_for_tariff(tariff)
        membership = Membership(
            client=client,
            tariff_plan=tariff,
            kind=tariff.kind,
            status="active",
            price_paid=float(tariff.price if price_paid is None else price_paid),
        )
        policy.initialize(membership, tariff, start_date)
        return membership

from __future__ import annotations

from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Date, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core import clock
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.client import Client
    from app.models.tariff_plan import TariffPlan

MEMBERSHIP_STATUSES = ("active", "expired", "frozen", "cancelled")


class Membership(Base):
    """Абонемент клієнта. Поведінка залежить від виду тарифу і делегується Strategy-політиці."""

    __tablename__ = "memberships"

    id: Mapped[int] = mapped_column(primary_key=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), index=True)
    tariff_plan_id: Mapped[int] = mapped_column(ForeignKey("tariff_plans.id"))
    kind: Mapped[str] = mapped_column(String(20))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    visits_left: Mapped[int | None] = mapped_column(Integer, nullable=True)
    price_paid: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(20), default="active", index=True)
    frozen_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=clock.now)

    client: Mapped[Client] = relationship(back_populates="memberships")
    tariff_plan: Mapped[TariffPlan] = relationship()

    @property
    def client_name(self) -> str:
        return self.client.full_name if self.client else ""

    @property
    def tariff_name(self) -> str:
        return self.tariff_plan.name if self.tariff_plan else ""

    @property
    def policy(self):
        """Strategy object that encapsulates rules for this membership kind."""
        from app.domain.membership.policies import policy_for

        return policy_for(self.kind, has_visit_limit=self.visits_left is not None)

    @property
    def days_left(self) -> int:
        return self.policy.days_left(self, clock.today())

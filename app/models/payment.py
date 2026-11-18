from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core import clock
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.client import Client
    from app.models.membership import Membership

PAYMENT_METHODS = ("cash", "card", "online")


class Payment(Base):
    """Оплата (за абонемент або індивідуальне заняття)."""

    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), index=True)
    membership_id: Mapped[int | None] = mapped_column(
        ForeignKey("memberships.id", ondelete="SET NULL"), nullable=True
    )
    booking_id: Mapped[int | None] = mapped_column(
        ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True
    )
    amount: Mapped[float] = mapped_column(Float)
    method: Mapped[str] = mapped_column(String(10), default="cash")
    purpose: Mapped[str] = mapped_column(String(255), default="")
    paid_at: Mapped[datetime] = mapped_column(DateTime, default=clock.now, index=True)

    client: Mapped[Client] = relationship(back_populates="payments")
    membership: Mapped[Membership | None] = relationship()
    booking: Mapped[Booking | None] = relationship()

    @property
    def client_name(self) -> str:
        return self.client.full_name if self.client else ""

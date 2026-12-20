from __future__ import annotations

from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Date, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core import clock
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.membership import Membership
    from app.models.notification import Notification
    from app.models.payment import Payment
    from app.models.visit import Visit


class Client(Base):
    """Клієнт фітнес-клубу.

    GRASP Information Expert: клієнт сам знає свій вік, поточний абонемент і час
    останнього відвідування, бо володіє потрібними для цього даними.
    """

    __tablename__ = "clients"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(255), index=True)
    birth_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    phone: Mapped[str] = mapped_column(String(32), default="")
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=clock.now)

    memberships: Mapped[list[Membership]] = relationship(
        back_populates="client", cascade="all, delete-orphan", order_by="Membership.start_date.desc()"
    )
    visits: Mapped[list[Visit]] = relationship(
        back_populates="client", cascade="all, delete-orphan", order_by="Visit.check_in_at.desc()"
    )
    bookings: Mapped[list[Booking]] = relationship(back_populates="client", cascade="all, delete-orphan")
    payments: Mapped[list[Payment]] = relationship(back_populates="client", cascade="all, delete-orphan")
    notifications: Mapped[list[Notification]] = relationship(
        back_populates="client", cascade="all, delete-orphan"
    )

    def age_on(self, day: date) -> int | None:
        if self.birth_date is None:
            return None
        b = self.birth_date
        return day.year - b.year - ((day.month, day.day) < (b.month, b.day))

    @property
    def age(self) -> int | None:
        return self.age_on(clock.today())

    @property
    def active_membership(self) -> Membership | None:
        """Current membership: active/frozen, preferring one that is valid today."""
        today = clock.today()
        current = [m for m in self.memberships if m.status in ("active", "frozen")]
        if not current:
            return None
        started = [m for m in current if m.start_date <= today]
        pool = started or current
        return max(pool, key=lambda m: (m.end_date, m.id))

    @property
    def last_visit_at(self) -> datetime | None:
        if not self.visits:
            return None
        return max(v.check_in_at for v in self.visits)

    @property
    def membership_status(self) -> str:
        """'active' | 'expired' | 'none' — used for list filtering and reports."""
        if self.active_membership is not None:
            return "active"
        return "expired" if self.memberships else "none"

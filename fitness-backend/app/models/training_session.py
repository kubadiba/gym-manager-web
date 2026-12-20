from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core import clock
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.hall import Hall
    from app.models.trainer import Trainer

ACTIVE_BOOKING_STATUSES = ("booked", "attended", "missed")


class TrainingSession(Base):
    """Заняття (групове або індивідуальне) у розкладі клубу."""

    __tablename__ = "training_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(255))
    kind: Mapped[str] = mapped_column(String(20))  # group | individual
    trainer_id: Mapped[int] = mapped_column(ForeignKey("trainers.id"), index=True)
    hall_id: Mapped[int] = mapped_column(ForeignKey("halls.id"), index=True)
    start_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    end_at: Mapped[datetime] = mapped_column(DateTime)
    capacity: Mapped[int] = mapped_column(Integer, default=1)
    price: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(20), default="scheduled")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=clock.now)

    trainer: Mapped[Trainer] = relationship(back_populates="sessions")
    hall: Mapped[Hall] = relationship()
    bookings: Mapped[list[Booking]] = relationship(back_populates="session")

    @property
    def trainer_name(self) -> str:
        return self.trainer.full_name if self.trainer else ""

    @property
    def hall_name(self) -> str:
        return self.hall.name if self.hall else ""

    @property
    def booked_count(self) -> int:
        return sum(1 for b in self.bookings if b.status in ACTIVE_BOOKING_STATUSES)

    @property
    def free_places(self) -> int:
        return max(0, self.capacity - self.booked_count)

    @property
    def duration_hours(self) -> float:
        return (self.end_at - self.start_at).total_seconds() / 3600

    def overlaps(self, start: datetime, end: datetime) -> bool:
        return self.start_at < end and start < self.end_at

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core import clock
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.client import Client
    from app.models.training_session import TrainingSession


class Booking(Base):
    """Запис клієнта на заняття."""

    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("training_sessions.id"), index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="booked")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=clock.now)

    session: Mapped[TrainingSession] = relationship(back_populates="bookings")
    client: Mapped[Client] = relationship(back_populates="bookings")

    @property
    def session_title(self) -> str:
        return self.session.title

    @property
    def session_start_at(self) -> datetime:
        return self.session.start_at

    @property
    def trainer_name(self) -> str:
        return self.session.trainer_name

    @property
    def hall_name(self) -> str:
        return self.session.hall_name

    @property
    def client_name(self) -> str:
        return self.client.full_name if self.client else ""

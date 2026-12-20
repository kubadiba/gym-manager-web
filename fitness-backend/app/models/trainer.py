from __future__ import annotations

from datetime import time
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.training_session import TrainingSession


def parse_hhmm(value: str) -> time:
    h, m = value.split(":")[:2]
    return time(int(h), int(m))


class Trainer(Base):
    """Тренер клубу з профілем і робочим графіком."""

    __tablename__ = "trainers"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(255), index=True)
    specialization: Mapped[str] = mapped_column(String(255), default="")
    phone: Mapped[str] = mapped_column(String(32), default="")
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    bio: Mapped[str] = mapped_column(Text, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    work_slots: Mapped[list[WorkSlot]] = relationship(
        back_populates="trainer",
        cascade="all, delete-orphan",
        order_by=lambda: [WorkSlot.weekday, WorkSlot.start_time],
    )
    sessions: Mapped[list[TrainingSession]] = relationship(back_populates="trainer")

    @property
    def schedule(self) -> list[WorkSlot]:
        return self.work_slots

    def is_working(self, weekday: int, start: time, end: time) -> bool:
        """Information Expert: trainer checks whether an interval fits his work schedule."""
        return any(s.weekday == weekday and s.covers(start, end) for s in self.work_slots)


class WorkSlot(Base):
    """Інтервал робочого графіка тренера в певний день тижня (0 = понеділок)."""

    __tablename__ = "work_slots"

    id: Mapped[int] = mapped_column(primary_key=True)
    trainer_id: Mapped[int] = mapped_column(ForeignKey("trainers.id", ondelete="CASCADE"))
    weekday: Mapped[int] = mapped_column(Integer)
    start_time: Mapped[str] = mapped_column(String(5))  # "HH:MM"
    end_time: Mapped[str] = mapped_column(String(5))

    trainer: Mapped[Trainer] = relationship(back_populates="work_slots")

    def covers(self, start: time, end: time) -> bool:
        return parse_hhmm(self.start_time) <= start and end <= parse_hhmm(self.end_time)

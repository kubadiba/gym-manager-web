"""Scheduling rules for training sessions (GRASP Pure Fabrication: keeps SessionService cohesive)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from app.core.exceptions import BadRequestError, ConflictError
from app.models import Hall, Trainer
from app.repositories import UnitOfWork

WEEKDAYS_UA = ["понеділок", "вівторок", "середу", "четвер", "п'ятницю", "суботу", "неділю"]


@dataclass
class SessionDraft:
    title: str
    kind: str
    trainer: Trainer
    hall: Hall
    start_at: datetime
    end_at: datetime
    capacity: int
    price: float


def _hm(value: datetime) -> str:
    return value.strftime("%H:%M")


class ScheduleValidator:
    """Checks a session draft: time sanity, capacity, hall/trainer availability, work schedule."""

    def __init__(self, uow: UnitOfWork):
        self.uow = uow

    def validate(self, draft: SessionDraft, exclude_id: int | None = None) -> None:
        self._check_time(draft)
        self._check_resources(draft)
        self._check_hall_free(draft, exclude_id)
        self._check_trainer_free(draft, exclude_id)
        self._check_work_schedule(draft)

    @staticmethod
    def _check_time(d: SessionDraft) -> None:
        if d.end_at <= d.start_at:
            raise BadRequestError("Час завершення заняття має бути пізніше за час початку")
        if d.end_at.date() != d.start_at.date():
            raise BadRequestError("Заняття має починатися і закінчуватися в один день")

    @staticmethod
    def _check_resources(d: SessionDraft) -> None:
        if not d.trainer.is_active:
            raise ConflictError(f"Тренер {d.trainer.full_name} неактивний")
        if not d.hall.is_active:
            raise ConflictError(f"Зал «{d.hall.name}» неактивний")
        if d.capacity > d.hall.capacity:
            raise ConflictError(
                f"Місткість заняття ({d.capacity}) перевищує місткість залу «{d.hall.name}» ({d.hall.capacity})"
            )

    def _check_hall_free(self, d: SessionDraft, exclude_id: int | None) -> None:
        busy = self.uow.sessions.overlapping(d.start_at, d.end_at, hall_id=d.hall.id, exclude_id=exclude_id)
        if busy:
            s = busy[0]
            raise ConflictError(
                f"Зал «{d.hall.name}» зайнятий у цей час: «{s.title}» {_hm(s.start_at)}–{_hm(s.end_at)}"
            )

    def _check_trainer_free(self, d: SessionDraft, exclude_id: int | None) -> None:
        busy = self.uow.sessions.overlapping(d.start_at, d.end_at, trainer_id=d.trainer.id, exclude_id=exclude_id)
        if busy:
            s = busy[0]
            raise ConflictError(
                f"Тренер {d.trainer.full_name} зайнятий у цей час: «{s.title}» {_hm(s.start_at)}–{_hm(s.end_at)}"
            )

    @staticmethod
    def _check_work_schedule(d: SessionDraft) -> None:
        weekday = d.start_at.weekday()
        if not d.trainer.is_working(weekday, d.start_at.time(), d.end_at.time()):
            slots = [f"{s.start_time}–{s.end_time}" for s in d.trainer.work_slots if s.weekday == weekday]
            hint = f" (графік: {', '.join(slots)})" if slots else " (у цей день тренер не працює)"
            raise ConflictError(
                f"Заняття виходить за межі робочого графіка тренера {d.trainer.full_name} "
                f"у {WEEKDAYS_UA[weekday]}{hint}"
            )

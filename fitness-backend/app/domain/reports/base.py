"""Report skeleton.

Pattern: Template Method — ``BaseReport.generate`` fixes the algorithm of every report:
``prepare`` (hook: validate/normalise params) → ``collect`` (read data via repositories) →
``aggregate`` (compute figures) → ``format`` (shape the API response). Concrete reports
override only the steps that differ, so all reports behave uniformly and new reports are
cheap to add (SOLID OCP, GRASP High Cohesion).
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any, Generic, TypeVar

from app.core.exceptions import BadRequestError
from app.repositories import UnitOfWork

P = TypeVar("P")


@dataclass(frozen=True)
class Period:
    date_from: date
    date_to: date

    @property
    def dt_from(self) -> datetime:
        return datetime.combine(self.date_from, time.min)

    @property
    def dt_to(self) -> datetime:
        """Exclusive upper bound."""
        return datetime.combine(self.date_to + timedelta(days=1), time.min)

    @property
    def days(self) -> int:
        return (self.date_to - self.date_from).days + 1

    def weekday_counts(self) -> list[int]:
        counts = [0] * 7
        day = self.date_from
        while day <= self.date_to:
            counts[day.weekday()] += 1
            day += timedelta(days=1)
        return counts


def make_period(date_from: date | None, date_to: date | None, default_from: date, default_to: date) -> Period:
    period = Period(date_from or default_from, date_to or default_to)
    if period.date_from > period.date_to:
        raise BadRequestError("Початкова дата періоду не може бути пізніше за кінцеву")
    if period.days > 3 * 366:
        raise BadRequestError("Занадто довгий період для звіту (максимум 3 роки)")
    return period


class BaseReport(ABC, Generic[P]):
    def __init__(self, uow: UnitOfWork):
        self.uow = uow

    def generate(self, **params: Any) -> Any:
        """The template method — the order of steps is fixed for every report."""
        prepared: P = self.prepare(**params)
        raw = self.collect(prepared)
        aggregated = self.aggregate(raw, prepared)
        return self.format(aggregated, prepared)

    @abstractmethod
    def prepare(self, **params: Any) -> P: ...

    @abstractmethod
    def collect(self, params: P) -> Any: ...

    @abstractmethod
    def aggregate(self, raw: Any, params: P) -> Any: ...

    def format(self, aggregated: Any, params: P) -> Any:
        """Hook with a default implementation: return aggregated data as is."""
        return aggregated

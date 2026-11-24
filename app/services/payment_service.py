from __future__ import annotations

from datetime import date, datetime, time, timedelta

from app.models import Payment
from app.repositories import UnitOfWork


class PaymentService:
    def __init__(self, uow: UnitOfWork):
        self.uow = uow

    def list(self, date_from: date | None = None, date_to: date | None = None) -> list[Payment]:
        dt_from = datetime.combine(date_from, time.min) if date_from else None
        dt_to = datetime.combine(date_to + timedelta(days=1), time.min) if date_to else None
        return self.uow.payments.between(dt_from, dt_to)

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.activity import SessionOut
from app.schemas.membership import MembershipOut


class DashboardOut(BaseModel):
    clients_total: int
    active_memberships: int
    visits_today: int
    inside_now: int
    income_month: float
    expiring_soon: list[MembershipOut]
    upcoming_sessions: list[SessionOut]


class ClientActivityRow(BaseModel):
    client_id: int
    client_name: str
    phone: str
    membership_status: Literal["active", "expired", "none"]
    tariff_name: str | None
    end_date: date | None
    visits_count: int
    bookings_count: int
    last_visit_at: datetime | None
    activity: Literal["high", "medium", "low", "none"]


class LabelAmount(BaseModel):
    label: str
    amount: float


class TariffIncome(BaseModel):
    tariff_name: str
    amount: float
    count: int


class MethodIncome(BaseModel):
    method: str
    amount: float


class IncomeReportOut(BaseModel):
    period: Literal["month", "year"]
    total: float
    by_day_or_month: list[LabelAmount]
    by_tariff: list[TariffIncome]
    by_method: list[MethodIncome]


class TrainerLoadRow(BaseModel):
    trainer_id: int
    trainer_name: str
    sessions_count: int
    hours: float
    booked_total: int
    by_weekday: list[float]


class HallLoadRow(BaseModel):
    hall_id: int
    hall_name: str
    sessions_count: int
    hours: float
    occupancy_percent: float
    by_weekday: list[float]

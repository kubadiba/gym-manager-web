from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import Money, ORMModel, OptionalDate

PaymentMethod = Literal["cash", "card", "online"]


class MembershipOut(ORMModel):
    id: int
    client_id: int
    client_name: str
    tariff_plan_id: int
    tariff_name: str
    kind: str
    start_date: date
    end_date: date
    visits_left: int | None
    price_paid: Money
    status: Literal["active", "expired", "frozen", "cancelled"]
    days_left: int


class MembershipCreate(BaseModel):
    client_id: int
    tariff_plan_id: int
    start_date: OptionalDate = None
    method: PaymentMethod = "cash"


class MyMembershipCreate(BaseModel):
    tariff_plan_id: int


class FreezeIn(BaseModel):
    days: int = Field(ge=1, le=90)

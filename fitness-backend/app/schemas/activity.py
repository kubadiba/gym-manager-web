"""Visits, sessions, bookings, payments, notifications, settings."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import HHMM, LocalDateTime, Money, ORMModel


class VisitOut(ORMModel):
    id: int
    client_id: int
    client_name: str
    membership_id: int | None
    check_in_at: datetime
    check_out_at: datetime | None


class CheckInIn(BaseModel):
    client_id: int


SessionKind = Literal["group", "individual"]


class SessionIn(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    kind: SessionKind = "group"
    trainer_id: int
    hall_id: int
    start_at: LocalDateTime
    end_at: LocalDateTime
    capacity: int = Field(default=1, ge=1, le=1000)
    price: float = Field(default=0, ge=0)


class SessionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    kind: SessionKind | None = None
    trainer_id: int | None = None
    hall_id: int | None = None
    start_at: LocalDateTime | None = None
    end_at: LocalDateTime | None = None
    capacity: int | None = Field(default=None, ge=1, le=1000)
    price: float | None = Field(default=None, ge=0)


class SessionOut(ORMModel):
    id: int
    title: str
    kind: SessionKind
    trainer_id: int
    trainer_name: str
    hall_id: int
    hall_name: str
    start_at: datetime
    end_at: datetime
    capacity: int
    booked_count: int
    price: Money
    status: Literal["scheduled", "cancelled", "completed"]


class BookIn(BaseModel):
    client_id: int | None = None


class AttendanceIn(BaseModel):
    status: Literal["attended", "missed"]


class BookingOut(ORMModel):
    id: int
    session_id: int
    session_title: str
    session_start_at: datetime
    trainer_name: str
    hall_name: str
    client_id: int
    client_name: str
    status: Literal["booked", "cancelled", "attended", "missed"]
    created_at: datetime


class PaymentOut(ORMModel):
    id: int
    client_id: int
    client_name: str
    membership_id: int | None
    booking_id: int | None
    amount: Money
    method: Literal["cash", "card", "online"]
    purpose: str
    paid_at: datetime


class NotificationOut(ORMModel):
    id: int
    client_id: int
    client_name: str
    kind: Literal["membership_expiring", "membership_expired", "booking", "info"]
    message: str
    channel: Literal["in_app", "email", "sms"]
    is_read: bool
    created_at: datetime


class ExpiryCheckOut(BaseModel):
    created: int


Channel = Literal["in_app", "email", "sms"]


class SettingsOut(BaseModel):
    club_name: str
    notify_days_before: int
    open_time: str
    close_time: str
    notification_channels: list[str]


class SettingsUpdate(BaseModel):
    club_name: str | None = Field(default=None, min_length=1, max_length=255)
    notify_days_before: int | None = Field(default=None, ge=0, le=60)
    open_time: HHMM | None = None
    close_time: HHMM | None = None
    notification_channels: list[Channel] | None = None

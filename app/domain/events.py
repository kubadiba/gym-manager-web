"""Domain events published through the EventBus (Observer pattern)."""
from dataclasses import dataclass, field
from datetime import date, datetime

from app.core import clock


@dataclass(kw_only=True, frozen=True)
class DomainEvent:
    occurred_at: datetime = field(default_factory=clock.now)


@dataclass(kw_only=True, frozen=True)
class MembershipPurchased(DomainEvent):
    membership_id: int
    client_id: int
    tariff_name: str
    start_date: date
    end_date: date
    amount: float


@dataclass(kw_only=True, frozen=True)
class MembershipExpiringSoon(DomainEvent):
    membership_id: int
    client_id: int
    tariff_name: str
    end_date: date
    days_left: int


@dataclass(kw_only=True, frozen=True)
class MembershipExpired(DomainEvent):
    membership_id: int
    client_id: int
    tariff_name: str
    end_date: date


@dataclass(kw_only=True, frozen=True)
class SessionCancelled(DomainEvent):
    session_id: int
    title: str
    start_at: datetime
    client_ids: tuple[int, ...]


@dataclass(kw_only=True, frozen=True)
class BookingCreated(DomainEvent):
    booking_id: int
    client_id: int
    session_title: str
    start_at: datetime
    hall_name: str

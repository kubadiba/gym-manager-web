"""Halls and tariff plans."""
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import Money, ORMModel

TariffKind = Literal["single", "visit_pack", "monthly", "yearly", "custom"]


class HallIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    capacity: int = Field(ge=1, le=1000)
    description: str = ""
    is_active: bool = True


class HallUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    capacity: int | None = Field(default=None, ge=1, le=1000)
    description: str | None = None
    is_active: bool | None = None


class HallOut(ORMModel):
    id: int
    name: str
    capacity: int
    description: str
    is_active: bool


class TariffIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    kind: TariffKind
    duration_days: int | None = Field(default=None, ge=0, le=3660)
    visits_limit: int | None = Field(default=None, ge=1, le=1000)
    price: float = Field(ge=0)
    description: str = ""
    is_active: bool = True


class TariffUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    kind: TariffKind | None = None
    duration_days: int | None = Field(default=None, ge=0, le=3660)
    visits_limit: int | None = Field(default=None, ge=1, le=1000)
    price: float | None = Field(default=None, ge=0)
    description: str | None = None
    is_active: bool | None = None


class TariffOut(ORMModel):
    id: int
    name: str
    kind: TariffKind
    duration_days: int
    visits_limit: int | None
    price: Money
    description: str
    is_active: bool

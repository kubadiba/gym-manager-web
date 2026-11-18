from datetime import date, datetime
from typing import Annotated

from pydantic import BaseModel, BeforeValidator, EmailStr, Field, field_validator

from app.schemas.common import ORMModel, OptionalDate, _empty_to_none, validate_birth_date
from app.schemas.membership import MembershipOut

OptionalEmail = Annotated[EmailStr | None, BeforeValidator(_empty_to_none)]


class ClientIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=255)
    birth_date: OptionalDate = None
    phone: str = ""
    email: OptionalEmail = None
    notes: str = ""

    _bd = field_validator("birth_date")(validate_birth_date)


class ClientUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    birth_date: OptionalDate = None
    phone: str | None = None
    email: OptionalEmail = None
    notes: str | None = None

    _bd = field_validator("birth_date")(validate_birth_date)


class MyClientUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    phone: str | None = None
    birth_date: OptionalDate = None

    _bd = field_validator("birth_date")(validate_birth_date)


class ClientOut(ORMModel):
    id: int
    full_name: str
    birth_date: date | None
    age: int | None
    phone: str
    email: str | None
    notes: str
    created_at: datetime
    active_membership: MembershipOut | None
    last_visit_at: datetime | None

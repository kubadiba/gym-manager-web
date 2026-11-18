from typing import Annotated

from pydantic import BaseModel, BeforeValidator, EmailStr, Field, model_validator

from app.schemas.common import HHMM, ORMModel, _empty_to_none

OptionalEmail = Annotated[EmailStr | None, BeforeValidator(_empty_to_none)]


class WorkSlotIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_time: HHMM
    end_time: HHMM

    @model_validator(mode="after")
    def _check_order(self):
        if self.start_time >= self.end_time:
            raise ValueError("Час початку має бути раніше за час завершення")
        return self


class WorkSlotOut(ORMModel):
    id: int
    weekday: int
    start_time: str
    end_time: str


class TrainerIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=255)
    specialization: str = ""
    phone: str = ""
    email: OptionalEmail = None
    bio: str = ""
    password: Annotated[str | None, BeforeValidator(_empty_to_none)] = Field(default=None, min_length=6)


class TrainerUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    specialization: str | None = None
    phone: str | None = None
    email: OptionalEmail = None
    bio: str | None = None
    is_active: bool | None = None


class TrainerOut(ORMModel):
    id: int
    full_name: str
    specialization: str
    phone: str
    email: str | None
    bio: str
    is_active: bool
    schedule: list[WorkSlotOut]

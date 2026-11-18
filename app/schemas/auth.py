from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.common import ORMModel, OptionalDate, validate_birth_date


class LoginIn(BaseModel):
    email: str
    password: str


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=2, max_length=255)
    phone: str = ""
    birth_date: OptionalDate = None

    _bd = field_validator("birth_date")(validate_birth_date)


class UserOut(ORMModel):
    id: int
    email: str
    role: str
    full_name: str
    client_id: int | None = None
    trainer_id: int | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut

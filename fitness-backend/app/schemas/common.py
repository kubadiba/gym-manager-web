"""Shared DTO helpers."""
import re
from datetime import date, datetime
from typing import Annotated, Any

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, PlainSerializer

_TIME_RE = re.compile(r"^(\d{1,2}):(\d{2})(?::\d{2})?$")


def _normalize_time(value: Any) -> str:
    if hasattr(value, "strftime"):
        return value.strftime("%H:%M")
    if not isinstance(value, str):
        raise ValueError("Час має бути у форматі ГГ:ХХ")
    m = _TIME_RE.match(value.strip())
    if not m:
        raise ValueError("Час має бути у форматі ГГ:ХХ")
    h, mi = int(m.group(1)), int(m.group(2))
    if h > 23 or mi > 59:
        raise ValueError("Некоректний час")
    return f"{h:02d}:{mi:02d}"


def _naive_local(value: datetime) -> datetime:
    """Datetimes are local club time without timezone; aware values are converted."""
    if value.tzinfo is not None:
        value = value.astimezone().replace(tzinfo=None)
    return value.replace(microsecond=0)


def _empty_to_none(value: Any) -> Any:
    if isinstance(value, str) and value.strip() == "":
        return None
    return value


def _money(value: float) -> float:
    return round(float(value or 0), 2)


HHMM = Annotated[str, BeforeValidator(_normalize_time)]
LocalDateTime = Annotated[datetime, AfterValidator(_naive_local)]
OptionalStr = Annotated[str | None, BeforeValidator(_empty_to_none)]
OptionalDate = Annotated[date | None, BeforeValidator(_empty_to_none)]
Money = Annotated[float, PlainSerializer(_money, return_type=float)]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def validate_birth_date(value: date | None) -> date | None:
    if value is None:
        return value
    today = date.today()
    if value > today:
        raise ValueError("Дата народження не може бути в майбутньому")
    if today.year - value.year > 120:
        raise ValueError("Некоректна дата народження")
    return value

"""Single source of "current time" (local club time, naive datetimes without microseconds)."""
from datetime import date, datetime


def now() -> datetime:
    return datetime.now().replace(microsecond=0)


def today() -> date:
    return date.today()

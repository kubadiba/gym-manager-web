from sqlalchemy import Boolean, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

TARIFF_KINDS = ("single", "visit_pack", "monthly", "yearly", "custom")


class TariffPlan(Base):
    """Тарифний план (разове відвідування, пакет відвідувань, місяць, рік, довільний)."""

    __tablename__ = "tariff_plans"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    kind: Mapped[str] = mapped_column(String(20))
    duration_days: Mapped[int] = mapped_column(Integer, default=30)
    visits_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    price: Mapped[float] = mapped_column(Float, default=0)
    description: Mapped[str] = mapped_column(Text, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.client import Client
    from app.models.membership import Membership


class Visit(Base):
    """Відвідування клубу (вхід/вихід)."""

    __tablename__ = "visits"

    id: Mapped[int] = mapped_column(primary_key=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), index=True)
    membership_id: Mapped[int | None] = mapped_column(
        ForeignKey("memberships.id", ondelete="SET NULL"), nullable=True
    )
    check_in_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    check_out_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    client: Mapped[Client] = relationship(back_populates="visits")
    membership: Mapped[Membership | None] = relationship()

    @property
    def client_name(self) -> str:
        return self.client.full_name if self.client else ""

    @property
    def is_open(self) -> bool:
        return self.check_out_at is None

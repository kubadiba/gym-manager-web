from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core import clock
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.client import Client
    from app.models.membership import Membership

NOTIFICATION_KINDS = ("membership_expiring", "membership_expired", "booking", "info")
NOTIFICATION_CHANNELS = ("in_app", "email", "sms")


class Notification(Base):
    """Повідомлення клієнту, надіслане певним каналом."""

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), index=True)
    membership_id: Mapped[int | None] = mapped_column(
        ForeignKey("memberships.id", ondelete="SET NULL"), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String(30))
    message: Mapped[str] = mapped_column(Text)
    channel: Mapped[str] = mapped_column(String(10), default="in_app")
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=clock.now)

    client: Mapped[Client] = relationship(back_populates="notifications")
    membership: Mapped[Membership | None] = relationship()

    @property
    def client_name(self) -> str:
        return self.client.full_name if self.client else ""

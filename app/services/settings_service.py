from __future__ import annotations

from app.core.exceptions import BadRequestError
from app.domain.club_settings import load_settings
from app.repositories import UnitOfWork
from app.schemas.activity import SettingsUpdate


class SettingsService:
    def __init__(self, uow: UnitOfWork):
        self.uow = uow

    def get(self) -> dict:
        return load_settings(self.uow.settings)

    def update(self, data: SettingsUpdate) -> dict:
        current = self.get()
        changes = {k: v for k, v in data.model_dump(exclude_unset=True).items() if v is not None}
        merged = {**current, **changes}
        if merged["open_time"] >= merged["close_time"]:
            raise BadRequestError("Час відкриття має бути раніше за час закриття")
        if "notification_channels" in changes:
            channels = list(dict.fromkeys(changes["notification_channels"]))
            changes["notification_channels"] = ["in_app"] + [c for c in channels if c != "in_app"]
        for key, value in changes.items():
            self.uow.settings.set(key, value)
        self.uow.commit()
        return self.get()

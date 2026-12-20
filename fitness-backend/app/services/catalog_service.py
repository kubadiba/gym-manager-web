"""Halls and tariff plans (reference data managed by the administrator)."""
from __future__ import annotations

from app.core.exceptions import BadRequestError, NotFoundError
from app.models import Hall, TariffPlan
from app.repositories import UnitOfWork
from app.schemas.catalog import HallIn, HallUpdate, TariffIn, TariffUpdate

DEFAULT_DURATION = {"single": 1, "visit_pack": 60, "monthly": 30, "yearly": 365, "custom": 30}


class HallService:
    def __init__(self, uow: UnitOfWork):
        self.uow = uow

    def list(self) -> list[Hall]:
        return self.uow.halls.list(order_by=Hall.id)

    def get(self, hall_id: int) -> Hall:
        hall = self.uow.halls.get(hall_id)
        if hall is None:
            raise NotFoundError("Зал не знайдено")
        return hall

    def create(self, data: HallIn) -> Hall:
        hall = self.uow.halls.add(Hall(**data.model_dump()))
        self.uow.commit()
        return hall

    def update(self, hall_id: int, data: HallUpdate) -> Hall:
        hall = self.get(hall_id)
        for key, value in data.model_dump(exclude_unset=True).items():
            if value is not None:
                setattr(hall, key, value)
        self.uow.commit()
        return hall

    def deactivate(self, hall_id: int) -> Hall:
        """Soft delete: sessions keep referencing the hall for history and reports."""
        hall = self.get(hall_id)
        hall.is_active = False
        self.uow.commit()
        return hall


class TariffService:
    def __init__(self, uow: UnitOfWork):
        self.uow = uow

    def list(self, active_only: bool = True) -> list[TariffPlan]:
        criteria = [TariffPlan.is_active.is_(True)] if active_only else []
        return self.uow.tariffs.list(*criteria, order_by=[TariffPlan.price, TariffPlan.id])

    def get(self, tariff_id: int) -> TariffPlan:
        tariff = self.uow.tariffs.get(tariff_id)
        if tariff is None:
            raise NotFoundError("Тарифний план не знайдено")
        return tariff

    @staticmethod
    def _normalize(values: dict) -> dict:
        kind = values["kind"]
        if not values.get("duration_days"):
            values["duration_days"] = DEFAULT_DURATION[kind]
        if kind == "single":
            values["visits_limit"] = 1
        elif kind == "visit_pack" and not values.get("visits_limit"):
            raise BadRequestError("Для пакета відвідувань потрібно вказати кількість відвідувань")
        elif kind in ("monthly", "yearly"):
            values["visits_limit"] = None
        return values

    def create(self, data: TariffIn) -> TariffPlan:
        tariff = self.uow.tariffs.add(TariffPlan(**self._normalize(data.model_dump())))
        self.uow.commit()
        return tariff

    def update(self, tariff_id: int, data: TariffUpdate) -> TariffPlan:
        tariff = self.get(tariff_id)
        current = {
            "name": tariff.name,
            "kind": tariff.kind,
            "duration_days": tariff.duration_days,
            "visits_limit": tariff.visits_limit,
            "price": tariff.price,
            "description": tariff.description,
            "is_active": tariff.is_active,
        }
        changes = data.model_dump(exclude_unset=True)
        for key, value in changes.items():
            if value is not None or key == "visits_limit":
                current[key] = value
        for key, value in self._normalize(current).items():
            setattr(tariff, key, value)
        self.uow.commit()
        return tariff

    def deactivate(self, tariff_id: int) -> TariffPlan:
        tariff = self.get(tariff_id)
        tariff.is_active = False
        self.uow.commit()
        return tariff

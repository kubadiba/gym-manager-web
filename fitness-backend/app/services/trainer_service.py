from __future__ import annotations

from datetime import date

from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.models import Client, Trainer, TrainingSession, User, WorkSlot
from app.models.user import ROLE_ADMIN, ROLE_TRAINER
from app.repositories import UnitOfWork
from app.schemas.trainer import TrainerIn, TrainerUpdate, WorkSlotIn
from app.services.auth_service import AuthService


class TrainerService:
    def __init__(self, uow: UnitOfWork, auth: AuthService):
        self.uow = uow
        self.auth = auth

    def list(self) -> list[Trainer]:
        return self.uow.trainers.all()

    def get(self, trainer_id: int) -> Trainer:
        trainer = self.uow.trainers.get(trainer_id)
        if trainer is None:
            raise NotFoundError("Тренера не знайдено")
        return trainer

    def create(self, data: TrainerIn) -> Trainer:
        values = data.model_dump(exclude={"password"})
        trainer = self.uow.trainers.add(Trainer(**values))
        if data.password:
            if not data.email:
                raise BadRequestError("Для створення облікового запису тренера потрібен email")
            self.auth.create_user(
                email=str(data.email),
                password=data.password,
                role=ROLE_TRAINER,
                full_name=trainer.full_name,
                trainer_id=trainer.id,
            )
        self.uow.commit()
        return trainer

    def update(self, trainer_id: int, data: TrainerUpdate) -> Trainer:
        trainer = self.get(trainer_id)
        for key, value in data.model_dump(exclude_unset=True).items():
            if value is not None or key == "email":
                setattr(trainer, key, value)
        self.uow.commit()
        return trainer

    def deactivate(self, trainer_id: int) -> Trainer:
        trainer = self.get(trainer_id)
        trainer.is_active = False
        self.uow.commit()
        return trainer

    def replace_schedule(self, trainer_id: int, slots: list[WorkSlotIn]) -> Trainer:
        trainer = self.get(trainer_id)
        trainer.work_slots.clear()
        self.uow.session.flush()
        for s in sorted(slots, key=lambda x: (x.weekday, x.start_time)):
            trainer.work_slots.append(WorkSlot(weekday=s.weekday, start_time=s.start_time, end_time=s.end_time))
        self.uow.commit()
        self.uow.refresh(trainer)
        return trainer

    def ensure_can_view_own(self, user: User, trainer_id: int) -> None:
        if user.role == ROLE_ADMIN:
            return
        if user.role == ROLE_TRAINER and user.trainer_id == trainer_id:
            return
        raise ForbiddenError("Ви можете переглядати лише власних клієнтів")

    def clients(self, trainer_id: int) -> list[Client]:
        self.get(trainer_id)
        return self.uow.clients.by_trainer(trainer_id)

    def sessions(self, trainer_id: int, date_from: date | None, date_to: date | None) -> list[TrainingSession]:
        self.get(trainer_id)
        return self.uow.sessions.find(date_from=date_from, date_to=date_to, trainer_id=trainer_id)

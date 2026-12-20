from datetime import date

from fastapi import APIRouter, Depends

from app.api.providers import get_trainer_service
from app.core.deps import get_current_user, require_roles
from app.models import User
from app.schemas.activity import SessionOut
from app.schemas.client import ClientOut
from app.schemas.trainer import TrainerIn, TrainerOut, TrainerUpdate, WorkSlotIn
from app.services.trainer_service import TrainerService

router = APIRouter(prefix="/trainers", tags=["Тренери"])
admin_only = [Depends(require_roles("admin"))]
authenticated = [Depends(get_current_user)]


@router.get("", response_model=list[TrainerOut], dependencies=authenticated)
def list_trainers(svc: TrainerService = Depends(get_trainer_service)):
    return svc.list()


@router.post("", response_model=TrainerOut, status_code=201, dependencies=admin_only)
def create_trainer(body: TrainerIn, svc: TrainerService = Depends(get_trainer_service)):
    return svc.create(body)


@router.get("/{trainer_id}", response_model=TrainerOut, dependencies=authenticated)
def get_trainer(trainer_id: int, svc: TrainerService = Depends(get_trainer_service)):
    return svc.get(trainer_id)


@router.put("/{trainer_id}", response_model=TrainerOut, dependencies=admin_only)
def update_trainer(trainer_id: int, body: TrainerUpdate, svc: TrainerService = Depends(get_trainer_service)):
    return svc.update(trainer_id, body)


@router.delete("/{trainer_id}", response_model=TrainerOut, dependencies=admin_only)
def delete_trainer(trainer_id: int, svc: TrainerService = Depends(get_trainer_service)):
    """Soft delete (is_active=false)."""
    return svc.deactivate(trainer_id)


@router.put("/{trainer_id}/schedule", response_model=TrainerOut, dependencies=admin_only)
def replace_schedule(
    trainer_id: int, body: list[WorkSlotIn], svc: TrainerService = Depends(get_trainer_service)
):
    return svc.replace_schedule(trainer_id, body)


@router.get("/{trainer_id}/clients", response_model=list[ClientOut])
def trainer_clients(
    trainer_id: int,
    user: User = Depends(require_roles("admin", "trainer")),
    svc: TrainerService = Depends(get_trainer_service),
):
    svc.ensure_can_view_own(user, trainer_id)
    return svc.clients(trainer_id)


@router.get("/{trainer_id}/sessions", response_model=list[SessionOut], dependencies=authenticated)
def trainer_sessions(
    trainer_id: int,
    date_from: date | None = None,
    date_to: date | None = None,
    svc: TrainerService = Depends(get_trainer_service),
):
    return svc.sessions(trainer_id, date_from, date_to)

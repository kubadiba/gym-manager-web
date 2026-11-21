from fastapi import APIRouter, Depends

from app.api.providers import get_hall_service
from app.core.deps import get_current_user, require_roles
from app.schemas.catalog import HallIn, HallOut, HallUpdate
from app.services.catalog_service import HallService

router = APIRouter(prefix="/halls", tags=["Зали"])
admin_only = [Depends(require_roles("admin"))]


@router.get("", response_model=list[HallOut], dependencies=[Depends(get_current_user)])
def list_halls(svc: HallService = Depends(get_hall_service)):
    return svc.list()


@router.post("", response_model=HallOut, status_code=201, dependencies=admin_only)
def create_hall(body: HallIn, svc: HallService = Depends(get_hall_service)):
    return svc.create(body)


@router.put("/{hall_id}", response_model=HallOut, dependencies=admin_only)
def update_hall(hall_id: int, body: HallUpdate, svc: HallService = Depends(get_hall_service)):
    return svc.update(hall_id, body)


@router.delete("/{hall_id}", response_model=HallOut, dependencies=admin_only)
def delete_hall(hall_id: int, svc: HallService = Depends(get_hall_service)):
    """Soft delete (is_active=false): the hall stays in history and reports."""
    return svc.deactivate(hall_id)

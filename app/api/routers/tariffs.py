from fastapi import APIRouter, Depends

from app.api.providers import get_tariff_service
from app.core.deps import require_roles
from app.schemas.catalog import TariffIn, TariffOut, TariffUpdate
from app.services.catalog_service import TariffService

router = APIRouter(prefix="/tariffs", tags=["Тарифні плани"])
admin_only = [Depends(require_roles("admin"))]


@router.get("", response_model=list[TariffOut])
def list_tariffs(active_only: bool = True, svc: TariffService = Depends(get_tariff_service)):
    """Public catalog (no authentication required)."""
    return svc.list(active_only)


@router.post("", response_model=TariffOut, status_code=201, dependencies=admin_only)
def create_tariff(body: TariffIn, svc: TariffService = Depends(get_tariff_service)):
    return svc.create(body)


@router.put("/{tariff_id}", response_model=TariffOut, dependencies=admin_only)
def update_tariff(tariff_id: int, body: TariffUpdate, svc: TariffService = Depends(get_tariff_service)):
    return svc.update(tariff_id, body)


@router.delete("/{tariff_id}", response_model=TariffOut, dependencies=admin_only)
def delete_tariff(tariff_id: int, svc: TariffService = Depends(get_tariff_service)):
    """Soft delete (is_active=false)."""
    return svc.deactivate(tariff_id)

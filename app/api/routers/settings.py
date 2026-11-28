from fastapi import APIRouter, Depends

from app.api.providers import get_settings_service
from app.core.deps import require_roles
from app.schemas.activity import SettingsOut, SettingsUpdate
from app.services.settings_service import SettingsService

router = APIRouter(prefix="/settings", tags=["Налаштування"], dependencies=[Depends(require_roles("admin"))])


@router.get("", response_model=SettingsOut)
def get_settings(svc: SettingsService = Depends(get_settings_service)):
    return svc.get()


@router.put("", response_model=SettingsOut)
def update_settings(body: SettingsUpdate, svc: SettingsService = Depends(get_settings_service)):
    return svc.update(body)

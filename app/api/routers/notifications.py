from fastapi import APIRouter, Depends

from app.api.providers import get_notification_service
from app.core.deps import require_roles
from app.schemas.activity import ExpiryCheckOut, NotificationOut
from app.services.notification_service import NotificationService

router = APIRouter(
    prefix="/notifications", tags=["Повідомлення"], dependencies=[Depends(require_roles("admin"))]
)


@router.get("", response_model=list[NotificationOut])
def list_notifications(client_id: int | None = None, svc: NotificationService = Depends(get_notification_service)):
    return svc.list(client_id)


@router.post("/run-expiry-check", response_model=ExpiryCheckOut)
def run_expiry_check(svc: NotificationService = Depends(get_notification_service)):
    return {"created": svc.run_expiry_check()}

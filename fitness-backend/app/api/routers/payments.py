from datetime import date

from fastapi import APIRouter, Depends

from app.api.providers import get_payment_service
from app.core.deps import require_roles
from app.schemas.activity import PaymentOut
from app.services.payment_service import PaymentService

router = APIRouter(prefix="/payments", tags=["Оплати"], dependencies=[Depends(require_roles("admin"))])


@router.get("", response_model=list[PaymentOut])
def list_payments(
    date_from: date | None = None,
    date_to: date | None = None,
    svc: PaymentService = Depends(get_payment_service),
):
    return svc.list(date_from, date_to)

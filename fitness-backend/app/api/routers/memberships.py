from fastapi import APIRouter, Depends

from app.api.providers import get_membership_service
from app.core.deps import require_roles
from app.schemas.membership import FreezeIn, MembershipCreate, MembershipOut
from app.services.membership_service import MembershipService

router = APIRouter(
    prefix="/memberships", tags=["Абонементи"], dependencies=[Depends(require_roles("admin"))]
)


@router.get("", response_model=list[MembershipOut])
def list_memberships(
    status: str | None = None,
    client_id: int | None = None,
    svc: MembershipService = Depends(get_membership_service),
):
    return svc.list(status=status, client_id=client_id)


@router.post("", response_model=MembershipOut, status_code=201)
def create_membership(body: MembershipCreate, svc: MembershipService = Depends(get_membership_service)):
    return svc.purchase(body.client_id, body.tariff_plan_id, body.start_date, body.method)


@router.post("/{membership_id}/freeze", response_model=MembershipOut)
def freeze(membership_id: int, body: FreezeIn, svc: MembershipService = Depends(get_membership_service)):
    return svc.freeze(membership_id, body.days)


@router.post("/{membership_id}/unfreeze", response_model=MembershipOut)
def unfreeze(membership_id: int, svc: MembershipService = Depends(get_membership_service)):
    return svc.unfreeze(membership_id)


@router.post("/{membership_id}/cancel", response_model=MembershipOut)
def cancel(membership_id: int, svc: MembershipService = Depends(get_membership_service)):
    return svc.cancel(membership_id)

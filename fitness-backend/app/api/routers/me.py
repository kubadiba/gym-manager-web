"""Personal cabinet of a client (role `client`)."""
from fastapi import APIRouter, Depends

from app.api.providers import get_client_service, get_membership_service, get_notification_service
from app.core.deps import get_current_client_id
from app.schemas.activity import BookingOut, NotificationOut, VisitOut
from app.schemas.client import ClientOut, MyClientUpdate
from app.schemas.membership import MembershipOut, MyMembershipCreate
from app.services.client_service import ClientService
from app.services.membership_service import MembershipService
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/me", tags=["Кабінет клієнта"])


@router.get("/client", response_model=ClientOut)
def my_profile(client_id: int = Depends(get_current_client_id), svc: ClientService = Depends(get_client_service)):
    return svc.get(client_id, refresh=True)


@router.put("/client", response_model=ClientOut)
def update_my_profile(
    body: MyClientUpdate,
    client_id: int = Depends(get_current_client_id),
    svc: ClientService = Depends(get_client_service),
):
    return svc.update(client_id, body)


@router.get("/memberships", response_model=list[MembershipOut])
def my_memberships(client_id: int = Depends(get_current_client_id), svc: ClientService = Depends(get_client_service)):
    return svc.memberships_of(client_id)


@router.post("/memberships", response_model=MembershipOut, status_code=201)
def buy_membership(
    body: MyMembershipCreate,
    client_id: int = Depends(get_current_client_id),
    svc: MembershipService = Depends(get_membership_service),
):
    """Online purchase: payment method is always `online`."""
    return svc.purchase(client_id, body.tariff_plan_id, None, "online")


@router.get("/visits", response_model=list[VisitOut])
def my_visits(client_id: int = Depends(get_current_client_id), svc: ClientService = Depends(get_client_service)):
    return svc.visits_of(client_id)


@router.get("/bookings", response_model=list[BookingOut])
def my_bookings(client_id: int = Depends(get_current_client_id), svc: ClientService = Depends(get_client_service)):
    return svc.bookings_of(client_id)


@router.get("/notifications", response_model=list[NotificationOut])
def my_notifications(
    client_id: int = Depends(get_current_client_id),
    svc: NotificationService = Depends(get_notification_service),
):
    return svc.list(client_id)


@router.post("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_read(
    notification_id: int,
    client_id: int = Depends(get_current_client_id),
    svc: NotificationService = Depends(get_notification_service),
):
    return svc.mark_read(notification_id, client_id)

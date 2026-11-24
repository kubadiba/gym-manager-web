from fastapi import APIRouter, Depends, Response

from app.api.providers import get_client_service
from app.core.deps import require_roles
from app.schemas.activity import BookingOut, VisitOut
from app.schemas.client import ClientIn, ClientOut, ClientUpdate
from app.schemas.membership import MembershipOut
from app.services.client_service import ClientService

router = APIRouter(prefix="/clients", tags=["Клієнти"])
staff = [Depends(require_roles("admin", "trainer"))]
admin_only = [Depends(require_roles("admin"))]


@router.get("", response_model=list[ClientOut], dependencies=staff)
def list_clients(
    search: str | None = None,
    status: str | None = None,
    svc: ClientService = Depends(get_client_service),
):
    """`status` = active | expired | none."""
    return svc.list(search, status)


@router.post("", response_model=ClientOut, status_code=201, dependencies=admin_only)
def create_client(body: ClientIn, svc: ClientService = Depends(get_client_service)):
    return svc.create(body)


@router.get("/{client_id}", response_model=ClientOut, dependencies=staff)
def get_client(client_id: int, svc: ClientService = Depends(get_client_service)):
    return svc.get(client_id, refresh=True)


@router.put("/{client_id}", response_model=ClientOut, dependencies=admin_only)
def update_client(client_id: int, body: ClientUpdate, svc: ClientService = Depends(get_client_service)):
    return svc.update(client_id, body)


@router.delete("/{client_id}", status_code=204, dependencies=admin_only)
def delete_client(client_id: int, svc: ClientService = Depends(get_client_service)):
    svc.delete(client_id)
    return Response(status_code=204)


@router.get("/{client_id}/memberships", response_model=list[MembershipOut], dependencies=staff)
def client_memberships(client_id: int, svc: ClientService = Depends(get_client_service)):
    return svc.memberships_of(client_id)


@router.get("/{client_id}/visits", response_model=list[VisitOut], dependencies=staff)
def client_visits(client_id: int, svc: ClientService = Depends(get_client_service)):
    return svc.visits_of(client_id)


@router.get("/{client_id}/bookings", response_model=list[BookingOut], dependencies=staff)
def client_bookings(client_id: int, svc: ClientService = Depends(get_client_service)):
    return svc.bookings_of(client_id)

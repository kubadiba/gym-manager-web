from datetime import date

from fastapi import APIRouter, Depends, Query

from app.api.providers import get_visit_service
from app.core.deps import require_roles
from app.schemas.activity import CheckInIn, VisitOut
from app.services.visit_service import VisitService

router = APIRouter(prefix="/visits", tags=["Відвідування"], dependencies=[Depends(require_roles("admin"))])


@router.get("", response_model=list[VisitOut])
def list_visits(
    day: date | None = Query(default=None, alias="date"),
    client_id: int | None = None,
    svc: VisitService = Depends(get_visit_service),
):
    """Visits for a day (default — today). With only `client_id`, returns all visits of the client."""
    return svc.list(day, client_id)


@router.post("/check-in", response_model=VisitOut, status_code=201)
def check_in(body: CheckInIn, svc: VisitService = Depends(get_visit_service)):
    return svc.check_in(body.client_id)


@router.post("/{visit_id}/check-out", response_model=VisitOut)
def check_out(visit_id: int, svc: VisitService = Depends(get_visit_service)):
    return svc.check_out(visit_id)

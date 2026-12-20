from datetime import date

from fastapi import APIRouter, Depends

from app.api.providers import get_booking_service, get_session_service
from app.core.deps import get_current_user, require_roles
from app.models import User
from app.schemas.activity import AttendanceIn, BookIn, BookingOut, SessionIn, SessionOut, SessionUpdate
from app.services.booking_service import BookingService
from app.services.session_service import SessionService

router = APIRouter(tags=["Заняття та записи"])
admin_only = [Depends(require_roles("admin"))]


@router.get("/sessions", response_model=list[SessionOut], dependencies=[Depends(get_current_user)])
def list_sessions(
    date_from: date | None = None,
    date_to: date | None = None,
    trainer_id: int | None = None,
    hall_id: int | None = None,
    kind: str | None = None,
    svc: SessionService = Depends(get_session_service),
):
    return svc.list(date_from, date_to, trainer_id, hall_id, kind)


@router.post("/sessions", response_model=SessionOut, status_code=201, dependencies=admin_only)
def create_session(body: SessionIn, svc: SessionService = Depends(get_session_service)):
    return svc.create(body)


@router.put("/sessions/{session_id}", response_model=SessionOut, dependencies=admin_only)
def update_session(session_id: int, body: SessionUpdate, svc: SessionService = Depends(get_session_service)):
    return svc.update(session_id, body)


@router.post("/sessions/{session_id}/cancel", response_model=SessionOut, dependencies=admin_only)
def cancel_session(session_id: int, svc: SessionService = Depends(get_session_service)):
    return svc.cancel(session_id)


@router.get("/sessions/{session_id}/bookings", response_model=list[BookingOut])
def session_bookings(
    session_id: int,
    user: User = Depends(require_roles("admin", "trainer")),
    svc: SessionService = Depends(get_session_service),
):
    return svc.bookings(session_id, user)


@router.post("/sessions/{session_id}/book", response_model=BookingOut, status_code=201)
def book_session(
    session_id: int,
    body: BookIn | None = None,
    user: User = Depends(require_roles("admin", "client")),
    svc: BookingService = Depends(get_booking_service),
):
    return svc.book(session_id, user, body.client_id if body else None)


@router.post("/bookings/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: int,
    user: User = Depends(require_roles("admin", "client")),
    svc: BookingService = Depends(get_booking_service),
):
    return svc.cancel(booking_id, user)


@router.post("/bookings/{booking_id}/attendance", response_model=BookingOut)
def mark_attendance(
    booking_id: int,
    body: AttendanceIn,
    user: User = Depends(require_roles("admin", "trainer")),
    svc: BookingService = Depends(get_booking_service),
):
    return svc.mark_attendance(booking_id, body.status, user)

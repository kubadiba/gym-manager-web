from datetime import date

from fastapi import APIRouter, Depends

from app.api.providers import get_report_facade
from app.core.deps import require_roles
from app.schemas.reports import ClientActivityRow, DashboardOut, HallLoadRow, IncomeReportOut, TrainerLoadRow
from app.services.report_facade import ReportFacade

router = APIRouter(prefix="/reports", tags=["Звіти"], dependencies=[Depends(require_roles("admin"))])


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(facade: ReportFacade = Depends(get_report_facade)):
    return facade.dashboard()


@router.get("/client-activity", response_model=list[ClientActivityRow])
def client_activity(
    date_from: date | None = None, date_to: date | None = None, facade: ReportFacade = Depends(get_report_facade)
):
    """Default period — last 30 days."""
    return facade.client_activity(date_from, date_to)


@router.get("/income", response_model=IncomeReportOut)
def income(
    period: str = "month",
    year: int | None = None,
    month: int | None = None,
    facade: ReportFacade = Depends(get_report_facade),
):
    """`period=month` → by day (labels `DD.MM`); `period=year` → by month (labels `Січ`..`Гру`)."""
    return facade.income(period, year, month)


@router.get("/trainer-load", response_model=list[TrainerLoadRow])
def trainer_load(
    date_from: date | None = None, date_to: date | None = None, facade: ReportFacade = Depends(get_report_facade)
):
    """Default period — current month. `by_weekday` = hours Mon..Sun."""
    return facade.trainer_load(date_from, date_to)


@router.get("/hall-load", response_model=list[HallLoadRow])
def hall_load(
    date_from: date | None = None, date_to: date | None = None, facade: ReportFacade = Depends(get_report_facade)
):
    """Default period — current month. Occupancy relative to club opening hours."""
    return facade.hall_load(date_from, date_to)

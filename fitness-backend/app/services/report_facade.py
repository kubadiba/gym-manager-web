"""Reports and dashboard.

Pattern: Facade — ``ReportFacade`` offers one simple interface to the reporting subsystem
(four Template Method reports, repositories, membership/session maintenance). The reports
router and the dashboard talk only to the facade and stay unaware of how figures are
collected (GRASP Low Coupling, Indirection).
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

from app.core import clock
from app.domain.club_settings import load_settings
from app.domain.reports.reports import ClientActivityReport, HallLoadReport, IncomeReport, TrainerLoadReport
from app.repositories import UnitOfWork
from app.services.membership_service import MembershipService
from app.services.session_service import SessionService


class ReportFacade:
    def __init__(self, uow: UnitOfWork, memberships: MembershipService, sessions: SessionService):
        self.uow = uow
        self.memberships = memberships
        self.sessions = sessions

    def _fresh(self) -> None:
        self.memberships.refresh_statuses()
        self.sessions.complete_finished()

    def dashboard(self) -> dict:
        self._fresh()
        today = clock.today()
        now = clock.now()
        month_start = datetime.combine(today.replace(day=1), time.min)
        notify_days = int(load_settings(self.uow.settings)["notify_days_before"])
        return {
            "clients_total": self.uow.clients.count(),
            "active_memberships": len(self.uow.memberships.find(status="active")),
            "visits_today": self.uow.visits.count_on(today),
            "inside_now": self.uow.visits.count_inside(),
            "income_month": round(self.uow.payments.total_between(month_start, now + timedelta(days=1)), 2),
            "expiring_soon": self.uow.memberships.expiring_between(today, today + timedelta(days=notify_days)),
            "upcoming_sessions": self.uow.sessions.upcoming(now, limit=8),
        }

    def client_activity(self, date_from: date | None = None, date_to: date | None = None) -> list[dict]:
        self._fresh()
        return ClientActivityReport(self.uow).generate(date_from=date_from, date_to=date_to)

    def income(self, period: str = "month", year: int | None = None, month: int | None = None) -> dict:
        return IncomeReport(self.uow).generate(period=period, year=year, month=month)

    def trainer_load(self, date_from: date | None = None, date_to: date | None = None) -> list[dict]:
        return TrainerLoadReport(self.uow).generate(date_from=date_from, date_to=date_to)

    def hall_load(self, date_from: date | None = None, date_to: date | None = None) -> list[dict]:
        return HallLoadReport(self.uow).generate(date_from=date_from, date_to=date_to)

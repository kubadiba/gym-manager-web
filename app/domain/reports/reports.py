"""Concrete reports (Template Method subclasses)."""
from __future__ import annotations

import calendar
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta

from app.core import clock
from app.core.exceptions import BadRequestError
from app.domain.club_settings import load_settings
from app.domain.reports.base import BaseReport, Period, make_period
from app.models.trainer import parse_hhmm

MONTHS_UA = ["Січ", "Лют", "Бер", "Кві", "Тра", "Чер", "Лип", "Сер", "Вер", "Жов", "Лис", "Гру"]
METHODS = ("cash", "card", "online")


def _r(value: float, digits: int = 2) -> float:
    return round(float(value), digits)


# ---------------------------------------------------------------------------------------------
class ClientActivityReport(BaseReport[Period]):
    """General list of clients with visit activity for the period (default — last 30 days)."""

    HIGH_PER_30_DAYS = 8
    MEDIUM_PER_30_DAYS = 3

    def prepare(self, date_from=None, date_to=None, **_) -> Period:
        today = clock.today()
        return make_period(date_from, date_to, today - timedelta(days=29), today)

    def collect(self, p: Period):
        clients = self.uow.clients.search(None)
        visits = self.uow.visits.between(p.dt_from, p.dt_to)
        bookings = self.uow.bookings.for_sessions_between(p.dt_from, p.dt_to)
        return clients, visits, bookings

    def aggregate(self, raw, p: Period):
        clients, visits, bookings = raw
        visits_by = defaultdict(int)
        bookings_by = defaultdict(int)
        for v in visits:
            visits_by[v.client_id] += 1
        for b in bookings:
            bookings_by[b.client_id] += 1
        return [(c, visits_by[c.id], bookings_by[c.id]) for c in clients]

    def _activity(self, visits: int, days: int) -> str:
        if visits == 0:
            return "none"
        per_30 = visits * 30 / max(days, 1)
        if per_30 >= self.HIGH_PER_30_DAYS:
            return "high"
        if per_30 >= self.MEDIUM_PER_30_DAYS:
            return "medium"
        return "low"

    def format(self, rows, p: Period):
        result = []
        for client, visits, bookings in rows:
            current = client.active_membership
            last = current or (max(client.memberships, key=lambda m: (m.end_date, m.id)) if client.memberships else None)
            result.append({
                "client_id": client.id,
                "client_name": client.full_name,
                "phone": client.phone or "",
                "membership_status": client.membership_status,
                "tariff_name": last.tariff_name if last else None,
                "end_date": last.end_date if last else None,
                "visits_count": visits,
                "bookings_count": bookings,
                "last_visit_at": client.last_visit_at,
                "activity": self._activity(visits, p.days),
            })
        result.sort(key=lambda r: (-r["visits_count"], r["client_name"]))
        return result


# ---------------------------------------------------------------------------------------------
@dataclass(frozen=True)
class IncomeParams:
    period: str
    year: int
    month: int
    range: Period


class IncomeReport(BaseReport[IncomeParams]):
    """Club income for a month (grouped by day) or a year (grouped by month)."""

    def prepare(self, period="month", year=None, month=None, **_) -> IncomeParams:
        today = clock.today()
        if period not in ("month", "year"):
            raise BadRequestError("Період має бути month або year")
        year = year or today.year
        month = month or today.month
        if not 1 <= month <= 12:
            raise BadRequestError("Місяць має бути від 1 до 12")
        if not 2000 <= year <= 2100:
            raise BadRequestError("Некоректний рік")
        if period == "month":
            rng = Period(date(year, month, 1), date(year, month, calendar.monthrange(year, month)[1]))
        else:
            rng = Period(date(year, 1, 1), date(year, 12, 31))
        return IncomeParams(period, year, month, rng)

    def collect(self, p: IncomeParams):
        return self.uow.payments.between(p.range.dt_from, p.range.dt_to)

    def aggregate(self, payments, p: IncomeParams):
        buckets_count = p.range.days if p.period == "month" else 12
        buckets = [0.0] * buckets_count
        by_tariff: dict[str, list] = defaultdict(lambda: [0.0, 0])
        by_method = {m: 0.0 for m in METHODS}
        for pay in payments:
            idx = pay.paid_at.day - 1 if p.period == "month" else pay.paid_at.month - 1
            buckets[idx] += pay.amount
            if pay.membership is not None:
                name = pay.membership.tariff_name
            elif pay.booking_id is not None:
                name = "Індивідуальні заняття"
            else:
                name = "Інше"
            by_tariff[name][0] += pay.amount
            by_tariff[name][1] += 1
            by_method[pay.method] = by_method.get(pay.method, 0.0) + pay.amount
        return buckets, by_tariff, by_method

    def format(self, agg, p: IncomeParams):
        buckets, by_tariff, by_method = agg
        if p.period == "month":
            labels = [f"{i + 1:02d}.{p.month:02d}" for i in range(len(buckets))]
        else:
            labels = MONTHS_UA
        return {
            "period": p.period,
            "total": _r(sum(buckets)),
            "by_day_or_month": [{"label": lbl, "amount": _r(a)} for lbl, a in zip(labels, buckets)],
            "by_tariff": sorted(
                ({"tariff_name": n, "amount": _r(v[0]), "count": v[1]} for n, v in by_tariff.items()),
                key=lambda r: -r["amount"],
            ),
            "by_method": [{"method": m, "amount": _r(a)} for m, a in by_method.items()],
        }


# ---------------------------------------------------------------------------------------------
class _LoadReport(BaseReport[Period]):
    """Shared steps of trainer/hall load reports (default period — current month)."""

    def prepare(self, date_from=None, date_to=None, **_) -> Period:
        today = clock.today()
        first = today.replace(day=1)
        last = today.replace(day=calendar.monthrange(today.year, today.month)[1])
        return make_period(date_from, date_to, first, last)

    @staticmethod
    def _accumulate(sessions, key):
        data: dict[int, dict] = defaultdict(lambda: {"count": 0, "hours": 0.0, "booked": 0, "wd": [0.0] * 7})
        for s in sessions:
            row = data[key(s)]
            row["count"] += 1
            row["hours"] += s.duration_hours
            row["booked"] += s.booked_count
            row["wd"][s.start_at.weekday()] += s.duration_hours
        return data


class TrainerLoadReport(_LoadReport):
    def collect(self, p: Period):
        sessions = self.uow.sessions.held_between(p.dt_from, p.dt_to)
        trainer_ids = {s.trainer_id for s in sessions}
        trainers = [t for t in self.uow.trainers.all() if t.is_active or t.id in trainer_ids]
        return trainers, sessions

    def aggregate(self, raw, p: Period):
        trainers, sessions = raw
        return trainers, self._accumulate(sessions, lambda s: s.trainer_id)

    def format(self, agg, p: Period):
        trainers, data = agg
        rows = []
        for t in trainers:
            d = data.get(t.id, {"count": 0, "hours": 0.0, "booked": 0, "wd": [0.0] * 7})
            rows.append({
                "trainer_id": t.id,
                "trainer_name": t.full_name,
                "sessions_count": d["count"],
                "hours": _r(d["hours"], 1),
                "booked_total": d["booked"],
                "by_weekday": [_r(h, 1) for h in d["wd"]],
            })
        return sorted(rows, key=lambda r: -r["hours"])


class HallLoadReport(_LoadReport):
    """Occupancy = scheduled hours / (club opening hours × days in the period)."""

    def collect(self, p: Period):
        sessions = self.uow.sessions.held_between(p.dt_from, p.dt_to)
        hall_ids = {s.hall_id for s in sessions}
        halls = [h for h in self.uow.halls.list() if h.is_active or h.id in hall_ids]
        settings = load_settings(self.uow.settings)
        return halls, sessions, settings

    def aggregate(self, raw, p: Period):
        halls, sessions, settings = raw
        open_t, close_t = parse_hhmm(settings["open_time"]), parse_hhmm(settings["close_time"])
        open_hours = (close_t.hour * 60 + close_t.minute - open_t.hour * 60 - open_t.minute) / 60
        return halls, self._accumulate(sessions, lambda s: s.hall_id), max(open_hours, 0.0)

    def format(self, agg, p: Period):
        halls, data, open_hours = agg
        available = open_hours * p.days
        rows = []
        for h in halls:
            d = data.get(h.id, {"count": 0, "hours": 0.0, "booked": 0, "wd": [0.0] * 7})
            rows.append({
                "hall_id": h.id,
                "hall_name": h.name,
                "sessions_count": d["count"],
                "hours": _r(d["hours"], 1),
                "occupancy_percent": _r(d["hours"] / available * 100, 1) if available else 0.0,
                "by_weekday": [_r(x, 1) for x in d["wd"]],
            })
        return sorted(rows, key=lambda r: r["hall_id"])

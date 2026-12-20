"""Demo data: ``python -m app.seed`` drops and recreates the database.

Creates users (admin / trainer / client), 4 trainers with work schedules, 3 halls, 5 tariff
plans, 16 clients with membership histories, ~3 months of visits and payments, sessions for
the last 4 weeks and the next 2 weeks with bookings, and notifications (via the real expiry
check -> EventBus -> NotificationObserver).
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from sqlalchemy.orm import Session, sessionmaker

from app.core import clock
from app.core.database import Base, SessionLocal, engine
from app.core.events import EventBus
from app.core.security import hash_password
from app.domain.club_settings import DEFAULT_SETTINGS
from app.domain.membership.factory import MembershipFactory
from app.domain.notifications.observers import register_observers
from app.models import (
    Booking,
    Client,
    Hall,
    Membership,
    Notification,
    Payment,
    TariffPlan,
    Trainer,
    TrainingSession,
    User,
    Visit,
    WorkSlot,
)
from app.repositories import UnitOfWork
from app.services.membership_service import MembershipService
from app.services.notification_service import NotificationService

HISTORY_DAYS = 90
SESSIONS_BACK_DAYS = 28
SESSIONS_AHEAD_DAYS = 14

TRAINERS = [
    # name, specialization, phone, email, bio, slots[(weekdays, start, end)]
    ("Олена Коваленко", "Йога, пілатес, стретчинг", "+380671112233", "trainer@club.ua",
     "Сертифікований інструктор з хатха-йоги, 8 років досвіду.",
     [((0, 2, 4), "08:00", "14:00"), ((1, 3), "15:00", "21:00"), ((5,), "09:00", "13:00")]),
    ("Андрій Шевчук", "Силовий тренінг, кросфіт", "+380672223344", "shevchuk@club.ua",
     "Майстер спорту з пауерліфтингу, тренер CrossFit Level 2.",
     [((0, 1, 2, 3, 4), "14:00", "21:00"), ((5,), "10:00", "15:00")]),
    ("Марія Бондар", "Функціональний тренінг, стретчинг", "+380673334455", "bondar@club.ua",
     "Фахівець з функціонального тренінгу та реабілітації.",
     [((0, 1, 2, 3, 4), "07:00", "13:00")]),
    ("Дмитро Ткаченко", "Бокс, TRX", "+380674445566", "tkachenko@club.ua",
     "КМС з боксу, проводить групові та персональні тренування.",
     [((1, 3, 5), "10:00", "20:00"), ((0, 2), "17:00", "21:00")]),
]

HALLS = [
    ("Тренажерний зал", 40, "Силові тренажери, вільні ваги, кардіозона."),
    ("Зал групових програм", 20, "Просторий зал для кросфіту, функціональних тренувань і боксу."),
    ("Студія йоги", 12, "Тиха студія з килимками, болстерами та м'яким світлом."),
]

TARIFFS = [
    ("Разове відвідування", "single", 1, 1, 200, "Одне відвідування тренажерного залу в день покупки."),
    ("Пакет 10 відвідувань", "visit_pack", 60, 10, 1500, "10 відвідувань протягом 60 днів."),
    ("Місячний безлім", "monthly", 30, None, 900, "Необмежена кількість відвідувань протягом 30 днів."),
    ("Річний абонемент", "yearly", 365, None, 8500, "Безлімітний доступ протягом року — найвигідніше."),
    ("Студентський квартал", "custom", 90, None, 2200, "90 днів безлімітного доступу для студентів."),
]

# (weekday, start, end, title, kind, trainer_idx, hall_idx, capacity, price)
WEEK_TEMPLATE = [
    (0, "07:30", "08:30", "Функціональний тренінг", "group", 2, 1, 18, 0),
    (0, "09:00", "10:00", "Хатха-йога", "group", 0, 2, 12, 0),
    (0, "15:00", "16:00", "Персональне силове тренування", "individual", 1, 0, 1, 450),
    (0, "18:00", "19:00", "Кросфіт", "group", 1, 1, 16, 0),
    (0, "19:00", "20:00", "Бокс для початківців", "group", 3, 1, 14, 0),
    (1, "10:00", "11:00", "Стретчинг", "group", 2, 2, 12, 0),
    (1, "12:00", "13:00", "Персональне тренування з боксу", "individual", 3, 0, 1, 500),
    (1, "17:00", "18:00", "Пілатес", "group", 0, 2, 12, 0),
    (1, "18:00", "19:00", "TRX", "group", 3, 1, 12, 0),
    (1, "19:00", "20:00", "Силовий тренінг", "group", 1, 1, 15, 0),
    (2, "07:30", "08:30", "Функціональний тренінг", "group", 2, 1, 18, 0),
    (2, "09:00", "10:00", "Хатха-йога", "group", 0, 2, 12, 0),
    (2, "11:00", "12:00", "Персональна йога", "individual", 0, 2, 1, 400),
    (2, "18:00", "19:00", "Кросфіт", "group", 1, 1, 16, 0),
    (2, "19:00", "20:00", "Бокс для початківців", "group", 3, 1, 14, 0),
    (3, "10:00", "11:00", "Стретчинг", "group", 2, 2, 12, 0),
    (3, "16:00", "17:00", "Персональне силове тренування", "individual", 1, 0, 1, 450),
    (3, "17:00", "18:00", "Пілатес", "group", 0, 2, 12, 0),
    (3, "18:00", "19:00", "TRX", "group", 3, 1, 12, 0),
    (3, "19:00", "20:00", "Силовий тренінг", "group", 1, 1, 15, 0),
    (4, "07:30", "08:30", "Функціональний тренінг", "group", 2, 1, 18, 0),
    (4, "09:00", "10:00", "Йога-флоу", "group", 0, 2, 12, 0),
    (4, "10:30", "11:30", "Персональний функціональний тренінг", "individual", 2, 0, 1, 400),
    (4, "18:00", "19:00", "Кросфіт", "group", 1, 1, 16, 0),
    (5, "10:00", "11:00", "Йога вихідного дня", "group", 0, 2, 12, 0),
    (5, "11:00", "12:00", "Бокс", "group", 3, 1, 14, 0),
    (5, "12:00", "13:00", "Силовий тренінг", "group", 1, 1, 15, 0),
]


@dataclass
class ClientSpec:
    name: str
    birth: date
    phone: str
    email: str | None
    profile: str  # see _create_history
    activity: float  # probability of a visit on a valid day
    notes: str = ""


CLIENTS = [
    ClientSpec("Ірина Мельник", date(1994, 4, 12), "+380501234567", "client@club.ua", "monthly_regular", 0.55,
               "Цікавиться йогою та пілатесом."),
    ClientSpec("Олександр Петренко", date(1988, 9, 3), "+380502345678", "o.petrenko@gmail.com", "yearly", 0.6),
    ClientSpec("Наталія Шевченко", date(1979, 1, 25), "+380503456789", "n.shevchenko@ukr.net", "expiring_1", 0.35),
    ClientSpec("Максим Бойко", date(2001, 7, 19), "+380504567890", "max.boyko@gmail.com", "student", 0.5,
               "Студент КПІ."),
    ClientSpec("Юлія Кравченко", date(1996, 11, 8), "+380505678901", "yulia.k@gmail.com", "pack", 0.3),
    ClientSpec("Сергій Ткачук", date(1985, 3, 30), "+380506789012", None, "expired_recent", 0.4),
    ClientSpec("Анна Савченко", date(1999, 5, 14), "+380507890123", "anna.savchenko@gmail.com", "frozen", 0.35,
               "Заморозка на час відрядження."),
    ClientSpec("Віктор Мороз", date(1972, 12, 2), "+380508901234", "v.moroz@ukr.net", "expiring_3", 0.25),
    ClientSpec("Катерина Лисенко", date(1990, 8, 21), "+380509012345", "k.lysenko@gmail.com", "monthly_regular", 0.45),
    ClientSpec("Дмитро Руденко", date(1993, 2, 17), "+380631234567", "d.rudenko@gmail.com", "expired_old", 0.3),
    ClientSpec("Оксана Гончаренко", date(1983, 6, 6), "+380632345678", "oksana.h@ukr.net", "pack_low", 0.2),
    ClientSpec("Андрій Литвиненко", date(2003, 10, 10), "+380633456789", "andrii.lyt@gmail.com", "single", 0.0),
    ClientSpec("Тетяна Поліщук", date(1987, 4, 28), "+380634567890", "t.polishchuk@gmail.com", "monthly_regular", 0.3),
    ClientSpec("Роман Захарченко", date(1998, 9, 15), "+380635678901", None, "none", 0.0,
               "Записався на консультацію."),
    ClientSpec("Світлана Кузьменко", date(1976, 7, 7), "+380636789012", "svitlana.k@ukr.net", "yearly", 0.2),
    ClientSpec("Богдан Ковальчук", date(2000, 1, 1), "+380637890123", "bohdan.k@gmail.com", "expiring_2", 0.5),
]


def _hm(value: str) -> time:
    h, m = value.split(":")
    return time(int(h), int(m))


class Seeder:
    def __init__(self, db: Session, rng: random.Random):
        self.db = db
        self.rng = rng
        self.today = clock.today()
        self.now = clock.now()
        self.factory = MembershipFactory()
        self.tariffs: dict[str, TariffPlan] = {}
        self.trainers: list[Trainer] = []
        self.halls: list[Hall] = []
        self.clients: list[tuple[Client, ClientSpec]] = []

    # --- reference data -----------------------------------------------------------------------
    def reference_data(self) -> None:
        from app.repositories.repositories import SettingRepository

        repo = SettingRepository(self.db)
        for key, value in DEFAULT_SETTINGS.items():
            repo.set(key, value)

        for name, cap, desc in HALLS:
            hall = Hall(name=name, capacity=cap, description=desc, is_active=True)
            self.db.add(hall)
            self.halls.append(hall)
        for name, kind, days, visits, price, desc in TARIFFS:
            t = TariffPlan(name=name, kind=kind, duration_days=days, visits_limit=visits, price=price,
                           description=desc, is_active=True)
            self.db.add(t)
            self.tariffs[kind] = t
        self.db.add(TariffPlan(name="Новорічна акція (архів)", kind="monthly", duration_days=30, visits_limit=None,
                               price=700, description="Акційний тариф минулого року.", is_active=False))
        for name, spec, phone, email, bio, slots in TRAINERS:
            trainer = Trainer(full_name=name, specialization=spec, phone=phone, email=email, bio=bio, is_active=True)
            for weekdays, start, end in slots:
                for wd in weekdays:
                    trainer.work_slots.append(WorkSlot(weekday=wd, start_time=start, end_time=end))
            self.db.add(trainer)
            self.trainers.append(trainer)
        self.db.flush()

        self.db.add_all([
            User(email="admin@club.ua", password_hash=hash_password("admin123"), role="admin",
                 full_name="Адміністратор клубу"),
            User(email="trainer@club.ua", password_hash=hash_password("trainer123"), role="trainer",
                 full_name=self.trainers[0].full_name, trainer_id=self.trainers[0].id),
        ])

    # --- clients and memberships --------------------------------------------------------------
    def _buy(self, client: Client, kind: str, start: date, method: str | None = None) -> Membership:
        tariff = self.tariffs[kind]
        m = self.factory.create(client, tariff, start)
        self.db.add(m)
        self.db.flush()
        paid_at = datetime.combine(start, time(self.rng.randint(8, 20), self.rng.choice([0, 15, 30, 45])))
        if paid_at > self.now:
            paid_at = self.now - timedelta(minutes=5)
        self.db.add(Payment(
            client_id=client.id, membership_id=m.id, amount=m.price_paid,
            method=method or self.rng.choice(["cash", "card", "card", "online"]),
            purpose=f"Абонемент «{tariff.name}»", paid_at=paid_at,
        ))
        return m

    def _monthly_chain(self, client: Client, current_end: date) -> None:
        """Consecutive monthly memberships covering the history, the last one ending on current_end."""
        duration = self.tariffs["monthly"].duration_days
        starts = []
        start = current_end - timedelta(days=duration - 1)
        while start + timedelta(days=duration) > self.today - timedelta(days=HISTORY_DAYS):
            starts.append(start)
            start -= timedelta(days=duration)
        for s in reversed(starts):
            self._buy(client, "monthly", s)

    def _create_history(self, client: Client, spec: ClientSpec) -> None:
        t, r = self.today, self.rng
        p = spec.profile
        if p == "monthly_regular":
            self._monthly_chain(client, t + timedelta(days=r.randint(8, 20)))
        elif p.startswith("expiring_"):
            self._monthly_chain(client, t + timedelta(days=int(p.split("_")[1])))
        elif p == "expired_recent":
            self._monthly_chain(client, t - timedelta(days=2))
        elif p == "expired_old":
            self._buy(client, "monthly", t - timedelta(days=80))
        elif p == "yearly":
            self._buy(client, "yearly", t - timedelta(days=r.randint(100, 250)))
        elif p == "student":
            self._buy(client, "custom", t - timedelta(days=95))
            self._buy(client, "custom", t - timedelta(days=5))
        elif p in ("pack", "pack_low"):
            self._buy(client, "visit_pack", t - timedelta(days=r.randint(80, 88)))
            self._buy(client, "visit_pack", t - timedelta(days=r.randint(15, 25)))
        elif p == "frozen":
            m = self._buy(client, "monthly", t - timedelta(days=12))
            freeze_from, days = t - timedelta(days=2), 14
            m.status = "frozen"
            m.frozen_until = freeze_from + timedelta(days=days - 1)
            m.end_date = m.end_date + timedelta(days=days)
        elif p == "single":
            day = t - timedelta(days=HISTORY_DAYS - 2)
            while day < t - timedelta(days=1):
                self._buy(client, "single", day, "cash")
                day += timedelta(days=r.randint(4, 9))

    def clients_and_memberships(self) -> None:
        for spec in CLIENTS:
            created = datetime.combine(self.today - timedelta(days=HISTORY_DAYS + self.rng.randint(5, 200)),
                                       time(10, 0))
            client = Client(full_name=spec.name, birth_date=spec.birth, phone=spec.phone, email=spec.email,
                            notes=spec.notes, created_at=created)
            self.db.add(client)
            self.db.flush()
            self.clients.append((client, spec))
            self._create_history(client, spec)
        demo = self.clients[0][0]
        self.db.add(User(email="client@club.ua", password_hash=hash_password("client123"), role="client",
                         full_name=demo.full_name, client_id=demo.id))
        self.db.flush()

    # --- visits ---------------------------------------------------------------------------------
    def _usable_membership(self, client: Client, day: date) -> Membership | None:
        for m in client.memberships:
            if m.status == "cancelled" or not (m.start_date <= day <= m.end_date):
                continue
            if m.status == "frozen" and m.frozen_until and day >= m.frozen_until - timedelta(days=13):
                continue  # frozen period (see profile "frozen")
            if m.visits_left is not None and m.visits_left <= 0:
                continue
            return m
        return None

    def visits(self) -> None:
        inside_today = 0
        for offset in range(HISTORY_DAYS, -1, -1):
            day = self.today - timedelta(days=offset)
            for client, spec in self.clients:
                if spec.profile == "single":
                    m = self._usable_membership(client, day)
                    prob = 1.0 if m is not None else 0.0
                else:
                    m = self._usable_membership(client, day)
                    prob = spec.activity * (0.6 if day.weekday() >= 5 else 1.0)
                if m is None or self.rng.random() >= prob:
                    continue
                if day == self.today and client.id == self.clients[0][0].id:
                    continue  # leave the demo client outside so check-in can be demonstrated
                hour = self.rng.choice([7, 8, 9, 10, 12, 13, 17, 18, 18, 19, 19, 20])
                check_in = datetime.combine(day, time(hour, self.rng.choice([0, 10, 20, 30, 40, 50])))
                if check_in > self.now:
                    continue
                check_out = check_in + timedelta(minutes=self.rng.randint(55, 130))
                if day == self.today and (check_out > self.now or inside_today < 2):
                    check_out = None
                    inside_today += 1
                m.policy.consume_visit(m)
                self.db.add(Visit(client_id=client.id, membership_id=m.id, check_in_at=check_in,
                                  check_out_at=check_out))
        self.db.flush()

    # --- sessions and bookings ------------------------------------------------------------------
    def sessions_and_bookings(self) -> None:
        start_day = self.today - timedelta(days=SESSIONS_BACK_DAYS)
        for offset in range(SESSIONS_BACK_DAYS + SESSIONS_AHEAD_DAYS + 1):
            day = start_day + timedelta(days=offset)
            for wd, st, en, title, kind, ti, hi, cap, price in WEEK_TEMPLATE:
                if wd != day.weekday():
                    continue
                s_at, e_at = datetime.combine(day, _hm(st)), datetime.combine(day, _hm(en))
                session = TrainingSession(
                    title=title, kind=kind, trainer=self.trainers[ti], hall=self.halls[hi],
                    start_at=s_at, end_at=e_at, capacity=cap, price=price,
                    status="completed" if e_at <= self.now else "scheduled",
                    created_at=datetime.combine(start_day - timedelta(days=3), time(9, 0)),
                )
                if offset == SESSIONS_BACK_DAYS + 9 and kind == "group" and hi == 1:
                    session.status = "cancelled"  # one cancelled session in the future for the demo
                self.db.add(session)
                self.db.flush()
                self._book(session)
        self.db.flush()

    def _book(self, session: TrainingSession) -> None:
        if session.status == "cancelled":
            return
        day = session.start_at.date()
        past = session.end_at <= self.now
        if session.kind == "individual":
            if self.rng.random() > (0.75 if past else 0.5):
                return
            candidates = [c for c, _ in self.clients]
            chosen = [self.rng.choice(candidates)]
        else:
            eligible = [c for c, spec in self.clients if spec.profile != "none" and self._has_active(c, day)]
            share = self.rng.uniform(0.2, 0.5) if past else self.rng.uniform(0.1, 0.35)
            k = min(len(eligible), session.capacity, max(1, round(len(eligible) * share)))
            chosen = self.rng.sample(eligible, k) if eligible else []
        for client in chosen:
            if past:
                status = "attended" if self.rng.random() < 0.85 else "missed"
            else:
                status = "booked"
            created = min(session.start_at - timedelta(days=self.rng.randint(1, 5)), self.now)
            booking = Booking(session=session, client=client, status=status, created_at=created)
            self.db.add(booking)
            self.db.flush()
            if session.kind == "individual":
                self.db.add(Payment(
                    client_id=client.id, booking_id=booking.id, amount=session.price,
                    method=self.rng.choice(["cash", "card", "online"]),
                    purpose=f"Індивідуальне заняття «{session.title}» {session.start_at:%d.%m.%Y %H:%M}",
                    paid_at=created,
                ))

    @staticmethod
    def _has_active(client: Client, day: date) -> bool:
        return any(m.status in ("active", "frozen") and m.start_date <= day <= m.end_date for m in client.memberships)

    # --- extra demo bookings for the demo client ------------------------------------------------
    def demo_client_bookings(self) -> None:
        demo = self.clients[0][0]
        upcoming = (
            self.db.query(TrainingSession)
            .filter(TrainingSession.start_at > self.now, TrainingSession.status == "scheduled",
                    TrainingSession.kind == "group", TrainingSession.trainer_id == self.trainers[0].id)
            .order_by(TrainingSession.start_at)
            .limit(2)
            .all()
        )
        for s in upcoming:
            if not any(b.client_id == demo.id for b in s.bookings) and s.booked_count < s.capacity:
                self.db.add(Booking(session=s, client=demo, status="booked", created_at=self.now - timedelta(hours=3)))
        self.db.flush()

    def finalize_statuses(self) -> None:
        for client, _ in self.clients:
            for m in client.memberships:
                if m.status == "active" and (m.end_date < self.today or m.policy.is_exhausted(m)):
                    m.status = "expired"

    def welcome_notifications(self) -> None:
        demo = self.clients[0][0]
        self.db.add(Notification(
            client_id=demo.id, kind="info", channel="in_app", is_read=True,
            message="Ласкаво просимо до FitLife! Розклад занять і ваші абонементи доступні в особистому кабінеті.",
            created_at=self.now - timedelta(days=20),
        ))


def seed(session_factory: sessionmaker | None = None, bind=None, verbose: bool = True) -> dict:
    session_factory = session_factory or SessionLocal
    bind = bind or engine
    import app.models  # noqa: F401

    Base.metadata.drop_all(bind=bind)
    Base.metadata.create_all(bind=bind)

    rng = random.Random(2026)
    with session_factory() as db:
        s = Seeder(db, rng)
        s.reference_data()
        s.clients_and_memberships()
        s.visits()
        s.sessions_and_bookings()
        s.demo_client_bookings()
        s.finalize_statuses()
        s.welcome_notifications()
        db.commit()

    # Real expiry check: EventBus -> NotificationObserver -> channel strategies/adapters.
    register_observers(EventBus.instance(), session_factory)
    with session_factory() as db:
        uow = UnitOfWork(db)
        created = NotificationService(uow, MembershipService(uow)).run_expiry_check()

    with session_factory() as db:
        stats = {
            "users": db.query(User).count(),
            "clients": db.query(Client).count(),
            "trainers": db.query(Trainer).count(),
            "halls": db.query(Hall).count(),
            "tariffs": db.query(TariffPlan).count(),
            "memberships": db.query(Membership).count(),
            "visits": db.query(Visit).count(),
            "sessions": db.query(TrainingSession).count(),
            "bookings": db.query(Booking).count(),
            "payments": db.query(Payment).count(),
            "notifications": db.query(Notification).count(),
            "expiry_notifications_created": created,
        }
    if verbose:
        print("База даних заповнена демонстраційними даними:")
        for key, value in stats.items():
            print(f"  {key}: {value}")
        print("Облікові записи: admin@club.ua/admin123, trainer@club.ua/trainer123, client@club.ua/client123")
    return stats


if __name__ == "__main__":
    seed()

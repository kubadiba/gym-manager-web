"""Test configuration: a temporary SQLite file DB, recreated before every test."""
import os
import pathlib
import tempfile

_TMP = tempfile.mkdtemp(prefix="fitness-tests-")
os.environ["FITNESS_DATABASE_URL"] = f"sqlite:///{pathlib.Path(_TMP, 'test.db').as_posix()}"
os.environ["FITNESS_ENABLE_SCHEDULER"] = "false"

from datetime import date, timedelta  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import app.models  # noqa: E402,F401
from app.core.database import Base, SessionLocal, engine  # noqa: E402
from app.core.events import EventBus  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.domain.notifications.observers import register_observers  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    register_observers(EventBus.instance(), SessionLocal)
    yield


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


def create_user(email: str, password: str, role: str, **links) -> None:
    with SessionLocal() as s:
        s.add(User(email=email, password_hash=hash_password(password), role=role, full_name=email, **links))
        s.commit()


def login(client: TestClient, email: str, password: str) -> TestClient:
    token = client.post("/api/auth/login", json={"email": email, "password": password}).json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client


@pytest.fixture
def anon():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def admin():
    create_user("admin@club.ua", "admin123", "admin")
    with TestClient(app) as c:
        yield login(c, "admin@club.ua", "admin123")


def future_weekday(weekday: int = 0, min_days: int = 7) -> date:
    d = date.today() + timedelta(days=min_days)
    while d.weekday() != weekday:
        d += timedelta(days=1)
    return d


class Api:
    """Small helper that builds domain objects through the public REST API (as admin)."""

    def __init__(self, c: TestClient):
        self.c = c

    def ok(self, resp, code=(200, 201)):
        assert resp.status_code in code, resp.text
        return resp.json()

    def client(self, name="Іван Петренко", **kw):
        return self.ok(self.c.post("/api/clients", json={"full_name": name, "phone": "+380501112233", **kw}))

    def tariff(self, kind="monthly", price=900, **kw):
        return self.ok(self.c.post("/api/tariffs", json={"name": f"Тариф {kind}", "kind": kind, "price": price, **kw}))

    def membership(self, client_id, tariff_id, **kw):
        return self.ok(self.c.post("/api/memberships", json={"client_id": client_id, "tariff_plan_id": tariff_id, **kw}))

    def trainer(self, name="Андрій Шевчук", slots=None, **kw):
        t = self.ok(self.c.post("/api/trainers", json={"full_name": name, **kw}))
        slots = slots if slots is not None else [{"weekday": d, "start_time": "08:00", "end_time": "20:00"} for d in range(6)]
        return self.ok(self.c.put(f"/api/trainers/{t['id']}/schedule", json=slots))

    def hall(self, name="Зал групових програм", capacity=20):
        return self.ok(self.c.post("/api/halls", json={"name": name, "capacity": capacity}))

    def session(self, trainer_id, hall_id, day: date, start="10:00", end="11:00", **kw):
        body = {
            "title": "Кросфіт", "kind": "group", "trainer_id": trainer_id, "hall_id": hall_id,
            "start_at": f"{day.isoformat()}T{start}", "end_at": f"{day.isoformat()}T{end}", "capacity": 10, "price": 0,
        }
        body.update(kw)
        return self.c.post("/api/sessions", json=body)


@pytest.fixture
def api(admin):
    return Api(admin)

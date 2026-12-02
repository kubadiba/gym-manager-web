"""Seed script produces consistent demo data usable by all roles."""
from fastapi.testclient import TestClient

from app.main import app
from app.seed import seed
from tests.conftest import login


def test_seed_and_demo_accounts():
    stats = seed(verbose=False)
    assert stats["clients"] >= 15 and stats["trainers"] == 4 and stats["halls"] == 3
    assert stats["sessions"] > 50 and stats["visits"] > 100 and stats["payments"] > 20
    assert stats["expiry_notifications_created"] > 0

    with TestClient(app) as c:
        login(c, "admin@club.ua", "admin123")
        d = c.get("/api/reports/dashboard").json()
        assert d["clients_total"] == stats["clients"]
        assert d["expiring_soon"] and d["upcoming_sessions"]
        assert c.get("/api/reports/trainer-load").status_code == 200

    with TestClient(app) as c:
        login(c, "client@club.ua", "client123")
        me = c.get("/api/me/client").json()
        assert me["active_membership"]["status"] == "active"
        assert c.get("/api/me/bookings").json()
        sessions = c.get("/api/sessions").json()
        assert sessions

    with TestClient(app) as c:
        login(c, "trainer@club.ua", "trainer123")
        me = c.get("/api/auth/me").json()
        assert me["trainer_id"] is not None
        assert c.get(f"/api/trainers/{me['trainer_id']}/clients").json()

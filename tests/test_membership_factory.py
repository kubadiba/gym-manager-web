"""Factory Method + Strategy: unit tests without the database, plus API-level freeze/unfreeze."""
from datetime import date, timedelta

import pytest

from app.core.exceptions import ConflictError
from app.domain.membership.factory import MembershipFactory
from app.domain.membership.policies import SingleVisitPolicy, TimeBasedPolicy, VisitPackPolicy, policy_for
from app.models import Client, TariffPlan

START = date(2026, 1, 1)


def tariff(kind, duration=30, visits=None, active=True):
    return TariffPlan(name=kind, kind=kind, duration_days=duration, visits_limit=visits, price=100, is_active=active)


@pytest.mark.parametrize(
    "kind,duration,visits,end,visits_left,policy",
    [
        ("single", 1, 1, date(2026, 1, 1), 1, SingleVisitPolicy),
        ("visit_pack", 60, 10, date(2026, 3, 1), 10, VisitPackPolicy),
        ("monthly", 30, None, date(2026, 1, 30), None, TimeBasedPolicy),
        ("yearly", 365, None, date(2026, 12, 31), None, TimeBasedPolicy),
        ("custom", 90, None, date(2026, 3, 31), None, TimeBasedPolicy),
        ("custom", 45, 8, date(2026, 2, 14), 8, VisitPackPolicy),
    ],
)
def test_factory_creates_membership_per_kind(kind, duration, visits, end, visits_left, policy):
    m = MembershipFactory().create(Client(full_name="Тест"), tariff(kind, duration, visits), START)
    assert m.kind == kind
    assert m.status == "active"
    assert m.start_date == START
    assert m.end_date == end
    assert m.visits_left == visits_left
    assert m.price_paid == 100
    assert isinstance(m.policy, policy)


def test_factory_rejects_inactive_tariff():
    with pytest.raises(ConflictError):
        MembershipFactory().create(Client(full_name="Тест"), tariff("monthly", active=False), START)


def test_visit_pack_policy_consumes_visits():
    m = MembershipFactory().create(Client(full_name="Т"), tariff("visit_pack", 60, 2), START)
    p = m.policy
    assert p.can_visit(m, START) == (True, None)
    p.consume_visit(m)
    p.consume_visit(m)
    assert m.visits_left == 0
    assert p.is_exhausted(m)
    ok, reason = p.can_visit(m, START)
    assert not ok and "відвідувань" in reason


def test_time_based_policy_unlimited_and_days_left():
    m = MembershipFactory().create(Client(full_name="Т"), tariff("monthly"), START)
    p = m.policy
    for _ in range(50):
        p.consume_visit(m)
    assert m.visits_left is None
    assert p.days_left(m, START) == 30
    assert p.days_left(m, date(2026, 1, 30)) == 1
    assert p.days_left(m, date(2026, 2, 5)) == 0
    assert not p.can_visit(m, date(2026, 2, 1))[0]


def test_policy_for_custom_depends_on_visit_limit():
    assert isinstance(policy_for("custom", has_visit_limit=True), VisitPackPolicy)
    assert isinstance(policy_for("custom", has_visit_limit=False), TimeBasedPolicy)


def test_purchase_creates_payment_and_notification(api):
    c = api.client(email="ivan@test.ua")
    t = api.tariff("visit_pack", price=1500, visits_limit=10)
    m = api.membership(c["id"], t["id"], method="card")
    assert m["visits_left"] == 10 and m["status"] == "active" and m["kind"] == "visit_pack"
    pays = api.c.get("/api/payments").json()
    assert len(pays) == 1 and pays[0]["amount"] == 1500 and pays[0]["method"] == "card"
    assert pays[0]["membership_id"] == m["id"]
    notes = api.c.get(f"/api/notifications?client_id={c['id']}").json()
    assert {n["channel"] for n in notes} == {"in_app", "email"}  # default channels; Observer + Adapter
    assert all(n["kind"] == "info" for n in notes)


def test_freeze_extends_end_date_and_unfreeze_restores(api):
    c = api.client()
    t = api.tariff("monthly")
    m = api.membership(c["id"], t["id"])
    end = date.fromisoformat(m["end_date"])
    frozen = api.ok(api.c.post(f"/api/memberships/{m['id']}/freeze", json={"days": 10}))
    assert frozen["status"] == "frozen"
    assert date.fromisoformat(frozen["end_date"]) == end + timedelta(days=10)
    assert api.c.post(f"/api/memberships/{m['id']}/freeze", json={"days": 5}).status_code == 409
    unfrozen = api.ok(api.c.post(f"/api/memberships/{m['id']}/unfreeze"))
    assert unfrozen["status"] == "active"
    assert date.fromisoformat(unfrozen["end_date"]) == end


def test_cancel_membership(api):
    c = api.client()
    m = api.membership(c["id"], api.tariff("monthly")["id"])
    assert api.ok(api.c.post(f"/api/memberships/{m['id']}/cancel"))["status"] == "cancelled"
    assert api.c.post(f"/api/memberships/{m['id']}/cancel").status_code == 409


def test_past_membership_auto_expires(api):
    c = api.client()
    t = api.tariff("custom", duration_days=5)
    api.membership(c["id"], t["id"], start_date=(date.today() - timedelta(days=10)).isoformat())
    listed = api.c.get(f"/api/clients/{c['id']}/memberships").json()
    assert listed[0]["status"] == "expired"
    assert listed[0]["days_left"] == 0
    assert api.c.get("/api/clients?status=expired").json()[0]["id"] == c["id"]
    assert api.c.get("/api/clients?status=active").json() == []

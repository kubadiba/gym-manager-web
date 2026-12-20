"""Chain of Responsibility for check-in."""
from datetime import date, timedelta

from app.domain.checkin.chain import (
    ClientExistsHandler,
    HasActiveMembershipHandler,
    MembershipValidHandler,
    NotAlreadyInsideHandler,
    VisitsLeftHandler,
    build_check_in_chain,
)


def check_in(api, client_id):
    return api.c.post("/api/visits/check-in", json={"client_id": client_id})


def test_chain_order():
    h = build_check_in_chain()
    order = []
    while h is not None:
        order.append(type(h))
        h = h._next
    assert order == [
        ClientExistsHandler, HasActiveMembershipHandler, MembershipValidHandler, VisitsLeftHandler,
        NotAlreadyInsideHandler,
    ]


def test_unknown_client(api):
    r = check_in(api, 12345)
    assert r.status_code == 409
    assert r.json()["detail"] == "Клієнта не знайдено"


def test_no_membership(api):
    c = api.client()
    r = check_in(api, c["id"])
    assert r.status_code == 409
    assert r.json()["detail"] == "У клієнта немає активного абонемента"


def test_successful_check_in_and_already_inside(api):
    c = api.client()
    api.membership(c["id"], api.tariff("monthly")["id"])
    r = check_in(api, c["id"])
    assert r.status_code == 201, r.text
    visit = r.json()
    assert visit["check_out_at"] is None and visit["client_name"] == c["full_name"]
    again = check_in(api, c["id"])
    assert again.status_code == 409
    assert "уже перебуває в клубі" in again.json()["detail"]
    out = api.ok(api.c.post(f"/api/visits/{visit['id']}/check-out"))
    assert out["check_out_at"] is not None
    assert api.c.post(f"/api/visits/{visit['id']}/check-out").status_code == 409
    assert check_in(api, c["id"]).status_code == 201  # unlimited membership: can come again
    assert len(api.c.get("/api/visits").json()) == 2
    assert api.c.get(f"/api/clients/{c['id']}").json()["last_visit_at"] is not None


def test_visit_pack_consumes_and_runs_out(api):
    c = api.client()
    m = api.membership(c["id"], api.tariff("visit_pack", visits_limit=2)["id"])
    for expected_left in (1, 0):
        v = check_in(api, c["id"])
        assert v.status_code == 201
        api.c.post(f"/api/visits/{v.json()['id']}/check-out")
        ms = api.c.get(f"/api/clients/{c['id']}/memberships").json()
        assert ms[0]["visits_left"] == expected_left
    r = check_in(api, c["id"])
    assert r.status_code == 409
    assert "відвідування" in r.json()["detail"]
    assert api.c.get(f"/api/clients/{c['id']}/memberships").json()[0]["id"] == m["id"]


def test_expired_membership(api):
    c = api.client()
    t = api.tariff("custom", duration_days=3)
    api.membership(c["id"], t["id"], start_date=(date.today() - timedelta(days=10)).isoformat())
    r = check_in(api, c["id"])
    assert r.status_code == 409
    assert "закінчився" in r.json()["detail"]


def test_frozen_membership(api):
    c = api.client()
    m = api.membership(c["id"], api.tariff("monthly")["id"])
    api.c.post(f"/api/memberships/{m['id']}/freeze", json={"days": 7})
    r = check_in(api, c["id"])
    assert r.status_code == 409
    assert "заморожено" in r.json()["detail"]


def test_not_started_membership(api):
    c = api.client()
    api.membership(c["id"], api.tariff("monthly")["id"], start_date=(date.today() + timedelta(days=3)).isoformat())
    r = check_in(api, c["id"])
    assert r.status_code == 409
    assert "ще не почав" in r.json()["detail"]


def test_prefers_unlimited_membership_over_pack(api):
    c = api.client()
    pack = api.membership(c["id"], api.tariff("visit_pack", visits_limit=5)["id"])
    api.membership(c["id"], api.tariff("monthly")["id"])
    check_in(api, c["id"])
    ms = {m["id"]: m for m in api.c.get(f"/api/clients/{c['id']}/memberships").json()}
    assert ms[pack["id"]]["visits_left"] == 5

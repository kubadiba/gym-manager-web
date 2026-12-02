"""Template Method reports behind the ReportFacade."""
from datetime import date, timedelta

from tests.conftest import future_weekday


def test_dashboard_shape_and_values(api):
    c = api.client()
    api.membership(c["id"], api.tariff("custom", duration_days=2, price=300)["id"])  # expiring soon
    api.c.post("/api/visits/check-in", json={"client_id": c["id"]})
    t = api.trainer()
    h = api.hall()
    api.session(t["id"], h["id"], future_weekday(1))
    d = api.ok(api.c.get("/api/reports/dashboard"))
    assert set(d) == {"clients_total", "active_memberships", "visits_today", "inside_now", "income_month",
                      "expiring_soon", "upcoming_sessions"}
    assert d["clients_total"] == 1
    assert d["active_memberships"] == 1
    assert d["visits_today"] == 1 and d["inside_now"] == 1
    assert d["income_month"] == 300
    assert len(d["expiring_soon"]) == 1 and d["expiring_soon"][0]["client_name"] == c["full_name"]
    assert len(d["upcoming_sessions"]) == 1


def test_income_report_month_and_year(api):
    c = api.client()
    api.membership(c["id"], api.tariff("monthly", price=900)["id"], method="card")
    api.membership(c["id"], api.tariff("single", price=200)["id"], method="cash")
    today = date.today()
    m = api.ok(api.c.get(f"/api/reports/income?period=month&year={today.year}&month={today.month}"))
    assert m["period"] == "month" and m["total"] == 1100
    assert len(m["by_day_or_month"]) >= 28
    assert m["by_day_or_month"][today.day - 1]["amount"] == 1100
    assert {r["method"]: r["amount"] for r in m["by_method"]} == {"cash": 200, "card": 900, "online": 0}
    assert {r["tariff_name"]: (r["amount"], r["count"]) for r in m["by_tariff"]} == {
        "Тариф monthly": (900, 1), "Тариф single": (200, 1)
    }
    y = api.ok(api.c.get(f"/api/reports/income?period=year&year={today.year}"))
    assert len(y["by_day_or_month"]) == 12 and y["total"] == 1100
    assert y["by_day_or_month"][today.month - 1]["amount"] == 1100
    assert api.c.get("/api/reports/income?period=decade").status_code == 400


def test_client_activity(api):
    active = api.client("Активний Клієнт")
    api.client("Пасивний Клієнт")
    api.membership(active["id"], api.tariff("monthly")["id"])
    v = api.c.post("/api/visits/check-in", json={"client_id": active["id"]}).json()
    api.c.post(f"/api/visits/{v['id']}/check-out")
    rows = api.ok(api.c.get("/api/reports/client-activity"))
    assert rows[0]["client_name"] == "Активний Клієнт"
    assert rows[0]["visits_count"] == 1 and rows[0]["activity"] == "low"
    assert rows[0]["membership_status"] == "active" and rows[0]["tariff_name"] == "Тариф monthly"
    assert rows[1]["activity"] == "none" and rows[1]["membership_status"] == "none"
    assert rows[1]["tariff_name"] is None and rows[1]["end_date"] is None


def test_trainer_and_hall_load(api):
    t = api.trainer()
    h = api.hall()
    day = future_weekday(2)
    api.session(t["id"], h["id"], day, "10:00", "11:30")
    api.session(t["id"], h["id"], day, "12:00", "13:00")
    params = f"date_from={day}&date_to={day}"
    tl = api.ok(api.c.get(f"/api/reports/trainer-load?{params}"))
    assert tl[0]["trainer_id"] == t["id"]
    assert tl[0]["sessions_count"] == 2 and tl[0]["hours"] == 2.5
    assert tl[0]["by_weekday"] == [0, 0, 2.5, 0, 0, 0, 0]
    hl = api.ok(api.c.get(f"/api/reports/hall-load?{params}"))
    assert hl[0]["hours"] == 2.5 and hl[0]["sessions_count"] == 2
    assert hl[0]["occupancy_percent"] == round(2.5 / 15 * 100, 1)  # club open 07:00–22:00
    assert len(hl[0]["by_weekday"]) == 7
    bad = api.c.get(f"/api/reports/hall-load?date_from={day}&date_to={day - timedelta(days=1)}")
    assert bad.status_code == 400

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import create_user, future_weekday, login


def setup_basic(api):
    trainer = api.trainer()
    hall = api.hall(capacity=20)
    return trainer, hall, future_weekday(0)


def test_create_session(api):
    t, h, day = setup_basic(api)
    r = api.session(t["id"], h["id"], day)
    assert r.status_code == 201, r.text
    s = r.json()
    assert s["start_at"] == f"{day.isoformat()}T10:00:00"
    assert s["trainer_name"] == t["full_name"] and s["hall_name"] == h["name"]
    assert s["booked_count"] == 0 and s["status"] == "scheduled"


def test_hall_conflict(api):
    t, h, day = setup_basic(api)
    t2 = api.trainer("Олена Коваленко")
    assert api.session(t["id"], h["id"], day).status_code == 201
    r = api.session(t2["id"], h["id"], day, "10:30", "11:30")
    assert r.status_code == 409
    assert "зайнятий" in r.json()["detail"] and h["name"] in r.json()["detail"]


def test_trainer_conflict(api):
    t, h, day = setup_basic(api)
    h2 = api.hall("Студія йоги", 12)
    assert api.session(t["id"], h["id"], day).status_code == 201
    r = api.session(t["id"], h2["id"], day, "10:59", "12:00")
    assert r.status_code == 409
    assert "Тренер" in r.json()["detail"]


def test_adjacent_sessions_do_not_conflict(api):
    t, h, day = setup_basic(api)
    assert api.session(t["id"], h["id"], day, "10:00", "11:00").status_code == 201
    assert api.session(t["id"], h["id"], day, "11:00", "12:00").status_code == 201


def test_outside_work_schedule(api):
    t = api.trainer(slots=[{"weekday": 0, "start_time": "09:00", "end_time": "12:00"}])
    h = api.hall()
    r = api.session(t["id"], h["id"], future_weekday(0), "11:30", "12:30")
    assert r.status_code == 409
    assert "робочого графіка" in r.json()["detail"]
    r = api.session(t["id"], h["id"], future_weekday(2), "10:00", "11:00")
    assert r.status_code == 409


def test_invalid_time_and_capacity(api):
    t, h, day = setup_basic(api)
    assert api.session(t["id"], h["id"], day, "11:00", "10:00").status_code == 400
    r = api.session(t["id"], h["id"], day, capacity=50)
    assert r.status_code == 409 and "місткість" in r.json()["detail"].lower()


def test_booking_rules(api):
    t, h, day = setup_basic(api)
    s = api.session(t["id"], h["id"], day, capacity=2).json()
    tariff = api.tariff("monthly", duration_days=60)
    c1, c2, c3 = (api.client(f"Клієнт {i}") for i in range(3))

    r = api.c.post(f"/api/sessions/{s['id']}/book", json={"client_id": c1["id"]})
    assert r.status_code == 409 and "абонемент" in r.json()["detail"]

    for c in (c1, c2, c3):
        api.membership(c["id"], tariff["id"])
    b1 = api.c.post(f"/api/sessions/{s['id']}/book", json={"client_id": c1["id"]})
    assert b1.status_code == 201 and b1.json()["status"] == "booked"
    dup = api.c.post(f"/api/sessions/{s['id']}/book", json={"client_id": c1["id"]})
    assert dup.status_code == 409 and "уже записаний" in dup.json()["detail"]
    assert api.c.post(f"/api/sessions/{s['id']}/book", json={"client_id": c2["id"]}).status_code == 201
    full = api.c.post(f"/api/sessions/{s['id']}/book", json={"client_id": c3["id"]})
    assert full.status_code == 409 and "вільних місць" in full.json()["detail"]

    cancelled = api.ok(api.c.post(f"/api/bookings/{b1.json()['id']}/cancel"))
    assert cancelled["status"] == "cancelled"
    assert api.c.post(f"/api/sessions/{s['id']}/book", json={"client_id": c3["id"]}).status_code == 201
    assert api.c.get("/api/sessions").json()[0]["booked_count"] == 2


def test_individual_session_creates_payment_without_membership(api):
    t, h, day = setup_basic(api)
    s = api.session(t["id"], h["id"], day, kind="individual", price=450, capacity=5).json()
    assert s["capacity"] == 1
    c = api.client()
    b = api.c.post(f"/api/sessions/{s['id']}/book", json={"client_id": c["id"]})
    assert b.status_code == 201
    pays = api.c.get("/api/payments").json()
    assert len(pays) == 1 and pays[0]["amount"] == 450 and pays[0]["booking_id"] == b.json()["id"]


def test_cancel_session_notifies_clients(api):
    t, h, day = setup_basic(api)
    s = api.session(t["id"], h["id"], day).json()
    c = api.client(email="c@test.ua")
    api.membership(c["id"], api.tariff("monthly", duration_days=60)["id"])
    api.c.post(f"/api/sessions/{s['id']}/book", json={"client_id": c["id"]})
    r = api.ok(api.c.post(f"/api/sessions/{s['id']}/cancel"))
    assert r["status"] == "cancelled"
    bookings = api.c.get(f"/api/sessions/{s['id']}/bookings").json()
    assert bookings[0]["status"] == "cancelled"
    texts = [n["message"] for n in api.c.get(f"/api/notifications?client_id={c['id']}").json()]
    assert any("скасовано" in t for t in texts)
    assert api.c.post(f"/api/sessions/{s['id']}/cancel").status_code == 409


def test_client_books_self_and_trainer_marks_attendance(api):
    trainer = api.ok(api.c.post("/api/trainers", json={"full_name": "Дмитро Ткаченко", "email": "d@club.ua", "password": "trainer123"}))
    api.c.put(f"/api/trainers/{trainer['id']}/schedule", json=[{"weekday": 0, "start_time": "08:00", "end_time": "20:00"}])
    other = api.trainer("Інший Тренер")
    h = api.hall()
    day = future_weekday(0)
    s = api.session(trainer["id"], h["id"], day).json()
    s_other = api.session(other["id"], h["id"], day, "12:00", "13:00").json()
    c = api.client()
    api.membership(c["id"], api.tariff("monthly", duration_days=60)["id"])
    create_user("me@client.ua", "client123", "client", client_id=c["id"])

    with TestClient(app) as cl:
        login(cl, "me@client.ua", "client123")
        b = cl.post(f"/api/sessions/{s['id']}/book")
        assert b.status_code == 201 and b.json()["client_id"] == c["id"]
        assert len(cl.get("/api/me/bookings").json()) == 1
        assert any(n["kind"] == "booking" for n in cl.get("/api/me/notifications").json())
        b_other = cl.post(f"/api/sessions/{s_other['id']}/book", json={"client_id": 999}).json()
        assert b_other["client_id"] == c["id"]  # client can only book for himself

    with TestClient(app) as tc:
        login(tc, "d@club.ua", "trainer123")
        assert tc.get(f"/api/sessions/{s['id']}/bookings").status_code == 200
        assert tc.get(f"/api/sessions/{s_other['id']}/bookings").status_code == 403
        r = tc.post(f"/api/bookings/{b.json()['id']}/attendance", json={"status": "attended"})
        assert r.status_code == 200 and r.json()["status"] == "attended"
        assert tc.post(f"/api/bookings/{b_other['id']}/attendance", json={"status": "missed"}).status_code == 403
        clients = tc.get(f"/api/trainers/{trainer['id']}/clients").json()
        assert [x["id"] for x in clients] == [c["id"]]
        assert tc.get(f"/api/trainers/{other['id']}/clients").status_code == 403


def test_session_filters_ignore_empty_params(api):
    t, h, day = setup_basic(api)
    api.session(t["id"], h["id"], day)
    r = api.c.get(f"/api/sessions?date_from={day}&date_to={day}&trainer_id=&hall_id=&kind=")
    assert r.status_code == 200 and len(r.json()) == 1
    assert api.c.get(f"/api/sessions?kind=individual").json() == []

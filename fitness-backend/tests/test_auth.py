from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import create_user, login


def test_login_success_and_me(admin):
    me = admin.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["role"] == "admin"
    assert set(me.json()) == {"id", "email", "role", "full_name", "client_id", "trainer_id"}


def test_login_wrong_password(anon):
    create_user("admin@club.ua", "admin123", "admin")
    r = anon.post("/api/auth/login", json={"email": "admin@club.ua", "password": "nope"})
    assert r.status_code == 401
    assert r.json()["detail"] == "Невірний email або пароль"


def test_requires_token(anon):
    r = anon.get("/api/clients")
    assert r.status_code == 401
    assert "авторизац" in r.json()["detail"]


def test_invalid_token(anon):
    r = anon.get("/api/auth/me", headers={"Authorization": "Bearer garbage"})
    assert r.status_code == 401


def test_register_creates_client_and_logs_in(anon):
    r = anon.post("/api/auth/register", json={
        "email": "new@client.ua", "password": "secret1", "full_name": "Олена Нова",
        "phone": "+380501234567", "birth_date": "1995-06-01",
    })
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["role"] == "client"
    assert body["user"]["client_id"] is not None
    anon.headers["Authorization"] = f"Bearer {body['access_token']}"
    profile = anon.get("/api/me/client").json()
    assert profile["full_name"] == "Олена Нова"
    assert profile["age"] >= 30


def test_register_duplicate_email(anon):
    payload = {"email": "dup@client.ua", "password": "secret1", "full_name": "Дублікат"}
    assert anon.post("/api/auth/register", json=payload).status_code == 200
    r = anon.post("/api/auth/register", json=payload)
    assert r.status_code == 409
    assert "вже існує" in r.json()["detail"]


def test_validation_error_is_ukrainian_string(anon):
    r = anon.post("/api/auth/register", json={"email": "bad", "password": "1"})
    assert r.status_code == 422
    assert isinstance(r.json()["detail"], str)
    assert "Некоректні дані" in r.json()["detail"]


def test_role_guards(api):
    c = api.client()
    create_user("client@club.ua", "client123", "client", client_id=c["id"])
    with TestClient(app) as cl:
        login(cl, "client@club.ua", "client123")
        assert cl.get("/api/clients").status_code == 403
        assert cl.get("/api/reports/dashboard").status_code == 403
        assert cl.get("/api/me/client").status_code == 200
        assert cl.get("/api/tariffs").status_code == 200
        assert cl.get("/api/sessions").status_code == 200


def test_trainer_created_with_login(api):
    t = api.ok(api.c.post("/api/trainers", json={"full_name": "Марія Бондар", "email": "maria@club.ua", "password": "trainer123"}))
    with TestClient(app) as tc:
        login(tc, "maria@club.ua", "trainer123")
        me = tc.get("/api/auth/me").json()
        assert me["role"] == "trainer" and me["trainer_id"] == t["id"]
        assert tc.get("/api/clients").status_code == 200  # read-only access
        assert tc.post("/api/clients", json={"full_name": "Х Х"}).status_code == 403


def test_tariffs_are_public(anon):
    assert anon.get("/api/tariffs").status_code == 200

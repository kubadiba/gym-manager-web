"""Observer + Strategy + Adapter: expiry check, channels, deduplication."""
from datetime import date, timedelta

from app.core.events import EventBus
from app.domain.events import BookingCreated
from app.domain.notifications.adapters import EmailAdapter, FakeSmsGatewayClient, FakeSmtpClient, SmsGatewayAdapter
from app.domain.notifications.channels import ChannelRegistry, InAppChannel, Recipient


def test_event_bus_is_singleton():
    assert EventBus() is EventBus.instance()


def test_event_bus_notifies_subscribers_of_base_types():
    bus = EventBus()
    received = []

    class Spy:
        def handle(self, event):
            received.append(event)

    from app.domain.events import DomainEvent

    spy = Spy()
    bus.subscribe(DomainEvent, spy)
    try:
        from datetime import datetime

        bus.publish(BookingCreated(booking_id=1, client_id=999, session_title="Х", start_at=datetime.now(), hall_name="З"))
    finally:
        bus.unsubscribe(DomainEvent, spy)
    assert len(received) == 1


def test_adapters_translate_to_provider_api():
    smtp, sms = FakeSmtpClient(), FakeSmsGatewayClient()
    r = Recipient(1, "Іван", "ivan@test.ua", "+380 50 111 22 33")
    assert EmailAdapter(smtp).send(r, "Тема", "Текст")
    assert "Subject: Тема" in smtp.outbox[0]
    assert SmsGatewayAdapter(sms).send(r, "Тема", "Текст")
    assert sms.sent[0]["recipients"] == ["+380501112233"]
    no_contacts = Recipient(2, "Анна", None, "")
    assert not EmailAdapter(smtp).send(no_contacts, "Т", "Т")
    assert not SmsGatewayAdapter(sms).send(no_contacts, "Т", "Т")


def test_registry_always_includes_in_app():
    reg = ChannelRegistry([InAppChannel(), SmsGatewayAdapter(FakeSmsGatewayClient())])
    assert [c.name for c in reg.resolve(["sms"])] == ["in_app", "sms"]


def test_expiry_check_creates_once(api):
    api.ok(api.c.put("/api/settings", json={"notification_channels": ["in_app", "email", "sms"], "notify_days_before": 3}))
    t_short = api.tariff("custom", duration_days=3)
    expiring = api.client("Скоро Закінчиться", email="soon@test.ua")
    expired = api.client("Вже Закінчився", email=None)
    fine = api.client("Все Добре")
    api.membership(expiring["id"], t_short["id"])  # ends in 2 days
    api.membership(expired["id"], t_short["id"], start_date=(date.today() - timedelta(days=5)).isoformat())
    api.membership(fine["id"], api.tariff("yearly", price=8000)["id"])

    before = len(api.c.get("/api/notifications").json())
    r = api.ok(api.c.post("/api/notifications/run-expiry-check"))
    # expiring: in_app + email + sms (3); expired: in_app + sms (no email) (2)
    assert r == {"created": 5}
    assert len(api.c.get("/api/notifications").json()) == before + 5
    assert api.ok(api.c.post("/api/notifications/run-expiry-check")) == {"created": 0}

    kinds = {n["kind"] for n in api.c.get(f"/api/notifications?client_id={expiring['id']}").json()}
    assert "membership_expiring" in kinds
    kinds = {n["kind"] for n in api.c.get(f"/api/notifications?client_id={expired['id']}").json()}
    assert "membership_expired" in kinds
    kinds = {n["kind"] for n in api.c.get(f"/api/notifications?client_id={fine['id']}").json()}
    assert kinds <= {"info"}


def test_settings_roundtrip(api):
    s = api.ok(api.c.get("/api/settings"))
    assert s == {
        "club_name": "FitLife", "notify_days_before": 3, "open_time": "07:00", "close_time": "22:00",
        "notification_channels": ["in_app", "email"],
    }
    s = api.ok(api.c.put("/api/settings", json={"club_name": "Sport Life", "open_time": "6:30", "notification_channels": ["sms"]}))
    assert s["club_name"] == "Sport Life" and s["open_time"] == "06:30"
    assert s["notification_channels"] == ["in_app", "sms"]
    assert api.c.put("/api/settings", json={"close_time": "05:00"}).status_code == 400
    assert api.c.put("/api/settings", json={"notification_channels": ["pigeon"]}).status_code == 422

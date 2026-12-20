"""Adapters to (fake) third-party messaging providers.

Pattern: Adapter — external SDKs have their own incompatible APIs (``FakeSmtpClient.send_mail``
expects a raw RFC-822 text, ``FakeSmsGatewayClient.push`` expects a JSON payload and returns a
status code). ``EmailAdapter`` and ``SmsGatewayAdapter`` convert them to our
``NotificationChannel`` interface, so the rest of the system (and the Strategy selection) is
unaware of provider details. Replacing a provider means writing a new adapter only
(GRASP Protected Variations).
"""
from __future__ import annotations

import logging

from app.domain.notifications.channels import NotificationChannel, Recipient

log = logging.getLogger("fitness.gateways")


class FakeSmtpClient:
    """Stand-in for a third-party SMTP/e-mail SDK. Only logs; nothing is really sent."""

    def __init__(self, sender: str = "no-reply@fitclub.ua"):
        self.sender = sender
        self.outbox: list[str] = []

    def send_mail(self, from_addr: str, to_addrs: list[str], raw_message: str) -> dict:
        self.outbox.append(raw_message)
        log.info("SMTP %s -> %s\n%s", from_addr, ", ".join(to_addrs), raw_message)
        return {}  # smtplib convention: dict of refused recipients


class FakeSmsGatewayClient:
    """Stand-in for an SMS gateway HTTP API (e.g. TurboSMS). Only logs."""

    def __init__(self, sender_name: str = "FitClub"):
        self.sender_name = sender_name
        self.sent: list[dict] = []

    def push(self, payload: dict) -> int:
        self.sent.append(payload)
        log.info("SMS gateway payload: %s", payload)
        return 200


class EmailAdapter(NotificationChannel):
    name = "email"

    def __init__(self, client: FakeSmtpClient):
        self._client = client

    def send(self, recipient: Recipient, subject: str, message: str) -> bool:
        if not recipient.email:
            return False
        raw = (
            f"From: {self._client.sender}\nTo: {recipient.email}\nSubject: {subject}\n"
            f"Content-Type: text/plain; charset=utf-8\n\nШановний(а) {recipient.full_name}!\n\n{message}"
        )
        refused = self._client.send_mail(self._client.sender, [recipient.email], raw)
        return recipient.email not in refused


class SmsGatewayAdapter(NotificationChannel):
    name = "sms"

    def __init__(self, client: FakeSmsGatewayClient):
        self._client = client

    def send(self, recipient: Recipient, subject: str, message: str) -> bool:
        phone = "".join(ch for ch in (recipient.phone or "") if ch.isdigit() or ch == "+")
        if len(phone) < 10:
            return False
        status = self._client.push(
            {"recipients": [phone], "sms": {"sender": self._client.sender_name, "text": message[:480]}}
        )
        return status == 200

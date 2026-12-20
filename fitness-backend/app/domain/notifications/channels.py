"""Notification delivery channels.

Pattern: Strategy — ``NotificationChannel`` is a family of interchangeable delivery algorithms
(in-app, e-mail, SMS). ``NotificationObserver`` chooses the strategies enabled in the club
settings at runtime, without knowing how each channel actually delivers a message.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class Recipient:
    client_id: int
    full_name: str
    email: str | None
    phone: str | None


class NotificationChannel(ABC):
    name: str

    @abstractmethod
    def send(self, recipient: Recipient, subject: str, message: str) -> bool:
        """Deliver the message. Returns False if the channel cannot reach the recipient."""


class InAppChannel(NotificationChannel):
    """Message is shown in the client's personal cabinet (stored as a Notification row)."""

    name = "in_app"

    def send(self, recipient: Recipient, subject: str, message: str) -> bool:
        return True


class ChannelRegistry:
    """Holds available channel strategies by name (GRASP Pure Fabrication)."""

    def __init__(self, channels: list[NotificationChannel]):
        self._channels = {c.name: c for c in channels}

    def get(self, name: str) -> NotificationChannel | None:
        return self._channels.get(name)

    def resolve(self, names: list[str]) -> list[NotificationChannel]:
        ordered = ["in_app"] + [n for n in names if n != "in_app"]  # in-app is always on
        return [c for n in dict.fromkeys(ordered) if (c := self.get(n)) is not None]

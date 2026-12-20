"""In-process event bus.

Pattern: Observer — ``EventBus`` is the Subject; observers subscribe to event types and are
notified when a service publishes a domain event. Publishers (services) know nothing about
who reacts (notifications, audit log...), so new reactions are added without modifying them
(SOLID OCP, GRASP Low Coupling / Indirection).

Pattern: Singleton — exactly one bus per process (``EventBus()`` always returns the same
instance, guarded by a lock), so observers registered at startup receive events published
anywhere in the application, including the background scheduler thread.
"""
from __future__ import annotations

import logging
import threading
from collections import defaultdict
from typing import Protocol

log = logging.getLogger("fitness.events")


class Observer(Protocol):
    def handle(self, event: object) -> None: ...


class EventBus:
    _instance: "EventBus | None" = None
    _lock = threading.Lock()

    def __new__(cls) -> "EventBus":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    instance = super().__new__(cls)
                    instance._subscribers = defaultdict(list)
                    cls._instance = instance
        return cls._instance

    @classmethod
    def instance(cls) -> "EventBus":
        return cls()

    def subscribe(self, event_type: type, observer: Observer) -> None:
        if observer not in self._subscribers[event_type]:
            self._subscribers[event_type].append(observer)

    def unsubscribe(self, event_type: type, observer: Observer) -> None:
        if observer in self._subscribers[event_type]:
            self._subscribers[event_type].remove(observer)

    def clear(self) -> None:
        self._subscribers.clear()

    def publish(self, event: object) -> None:
        """Notify observers of the event class and of all its base classes."""
        for event_type in type(event).__mro__:
            for observer in list(self._subscribers.get(event_type, ())):
                try:
                    observer.handle(event)
                except Exception:  # one failing observer must not break the others
                    log.exception("Observer %r failed on %s", observer, type(event).__name__)

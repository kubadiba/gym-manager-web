"""Background planner: runs the membership expiry check on startup and then every hour."""
from __future__ import annotations

import asyncio
import logging

from app.core.database import SessionLocal
from app.repositories import UnitOfWork
from app.services.membership_service import MembershipService
from app.services.notification_service import NotificationService

log = logging.getLogger("fitness.scheduler")


def run_expiry_check_job() -> int:
    with SessionLocal() as db:
        uow = UnitOfWork(db)
        return NotificationService(uow, MembershipService(uow)).run_expiry_check()


async def expiry_check_loop(interval_seconds: int) -> None:
    while True:
        try:
            created = await asyncio.to_thread(run_expiry_check_job)
            log.info("Expiry check finished: %s notifications created", created)
        except Exception:  # keep the loop alive
            log.exception("Expiry check failed")
        await asyncio.sleep(interval_seconds)

"""Visits: check-in through the validation chain, check-out, history."""
from __future__ import annotations

from datetime import date

from app.core import clock
from app.core.exceptions import ConflictError, NotFoundError
from app.domain.checkin.chain import CheckInContext, CheckInHandler, build_check_in_chain
from app.models import Visit
from app.repositories import UnitOfWork


class VisitService:
    def __init__(self, uow: UnitOfWork, chain: CheckInHandler | None = None):
        self.uow = uow
        self.chain = chain or build_check_in_chain()

    def list(self, day: date | None = None, client_id: int | None = None) -> list[Visit]:
        if day is None and client_id is None:
            day = clock.today()
        return self.uow.visits.on_day(day, client_id)

    def check_in(self, client_id: int) -> Visit:
        ctx = self.chain.handle(CheckInContext(client_id=client_id, today=clock.today(), uow=self.uow))
        membership = ctx.membership
        policy = membership.policy
        policy.consume_visit(membership)  # Strategy decides whether a visit is consumed
        if policy.is_exhausted(membership):
            membership.status = "expired"
        visit = self.uow.visits.add(
            Visit(client_id=ctx.client.id, membership_id=membership.id, check_in_at=clock.now())
        )
        self.uow.commit()
        return visit

    def check_out(self, visit_id: int) -> Visit:
        visit = self.uow.visits.get(visit_id)
        if visit is None:
            raise NotFoundError("Відвідування не знайдено")
        if visit.check_out_at is not None:
            raise ConflictError("Вихід для цього відвідування вже зареєстровано")
        visit.check_out_at = max(clock.now(), visit.check_in_at)
        self.uow.commit()
        return visit

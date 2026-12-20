"""Generic repository.

Pattern: Repository — hides SQLAlchemy queries behind a collection-like interface, so the
service layer works with domain objects and does not know how they are stored
(GRASP Pure Fabrication + Protected Variations; SOLID DIP).
"""
from typing import Any, Generic, Sequence, TypeVar

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import Base

T = TypeVar("T", bound=Base)


class BaseRepository(Generic[T]):
    model: type[T]

    def __init__(self, session: Session):
        self.session = session

    def get(self, entity_id: Any) -> T | None:
        return self.session.get(self.model, entity_id)

    def list(self, *criteria, order_by=None) -> list[T]:
        stmt = select(self.model).where(*criteria)
        if order_by is not None:
            stmt = stmt.order_by(*(order_by if isinstance(order_by, (list, tuple)) else [order_by]))
        return list(self.session.scalars(stmt))

    def count(self, *criteria) -> int:
        stmt = select(func.count()).select_from(self.model).where(*criteria)
        return int(self.session.scalar(stmt) or 0)

    def add(self, entity: T) -> T:
        self.session.add(entity)
        self.session.flush()
        return entity

    def add_all(self, entities: Sequence[T]) -> None:
        self.session.add_all(entities)
        self.session.flush()

    def delete(self, entity: T) -> None:
        self.session.delete(entity)
        self.session.flush()

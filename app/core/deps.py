"""FastAPI dependencies: DB session, Unit of Work, current user and role guards.

Dependency Injection (SOLID DIP): routers and services receive collaborators through
``Depends`` instead of constructing them, which keeps them loosely coupled and testable.
"""
from collections.abc import Iterator

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.exceptions import ForbiddenError, NotFoundError, UnauthorizedError
from app.core.security import decode_access_token
from app.models import User
from app.repositories import UnitOfWork

_bearer = HTTPBearer(auto_error=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_uow(db: Session = Depends(get_db)) -> UnitOfWork:
    return UnitOfWork(db)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    uow: UnitOfWork = Depends(get_uow),
) -> User:
    if credentials is None or not credentials.credentials:
        raise UnauthorizedError("Необхідна авторизація")
    payload = decode_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        raise UnauthorizedError("Недійсний або прострочений токен доступу")
    user = uow.users.get(int(payload["sub"]))
    if user is None:
        raise UnauthorizedError("Користувача не знайдено")
    return user


def require_roles(*roles: str):
    """Factory of role-guard dependencies, e.g. ``Depends(require_roles("admin"))``."""

    def guard(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise ForbiddenError("Недостатньо прав для виконання цієї дії")
        return user

    return guard


def get_current_client_id(user: User = Depends(require_roles("client"))) -> int:
    if user.client_id is None:
        raise NotFoundError("Профіль клієнта не знайдено")
    return user.client_id

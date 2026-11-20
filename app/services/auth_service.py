from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.security import create_access_token, hash_password, verify_password
from app.models import Client, User
from app.models.user import ROLE_CLIENT
from app.repositories import UnitOfWork
from app.schemas.auth import RegisterIn


class AuthService:
    def __init__(self, uow: UnitOfWork):
        self.uow = uow

    def _token_response(self, user: User) -> dict:
        return {
            "access_token": create_access_token(user.id, user.role),
            "token_type": "bearer",
            "user": user,
        }

    def login(self, email: str, password: str) -> dict:
        user = self.uow.users.by_email(email.strip())
        if user is None or not verify_password(password, user.password_hash):
            raise UnauthorizedError("Невірний email або пароль")
        return self._token_response(user)

    def register(self, data: RegisterIn) -> dict:
        email = str(data.email).lower()
        if self.uow.users.by_email(email):
            raise ConflictError("Користувач з таким email вже існує")
        client = self.uow.clients.add(
            Client(full_name=data.full_name.strip(), birth_date=data.birth_date, phone=data.phone, email=email)
        )
        user = self.uow.users.add(
            User(
                email=email,
                password_hash=hash_password(data.password),
                role=ROLE_CLIENT,
                full_name=client.full_name,
                client_id=client.id,
            )
        )
        self.uow.commit()
        return self._token_response(user)

    def create_user(self, *, email: str, password: str, role: str, full_name: str, **links) -> User:
        if self.uow.users.by_email(email):
            raise ConflictError("Користувач з таким email вже існує")
        return self.uow.users.add(
            User(email=email.lower(), password_hash=hash_password(password), role=role, full_name=full_name, **links)
        )

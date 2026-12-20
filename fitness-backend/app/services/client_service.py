from __future__ import annotations

from app.core.exceptions import NotFoundError
from app.models import Booking, Client, Membership, Visit
from app.repositories import UnitOfWork
from app.schemas.client import ClientIn, ClientUpdate, MyClientUpdate
from app.services.membership_service import MembershipService


class ClientService:
    def __init__(self, uow: UnitOfWork, memberships: MembershipService):
        self.uow = uow
        self.memberships = memberships

    def list(self, search: str | None = None, status: str | None = None) -> list[Client]:
        self.memberships.refresh_statuses()
        clients = self.uow.clients.search(search)
        if status in ("active", "expired", "none"):
            clients = [c for c in clients if c.membership_status == status]
        return clients

    def get(self, client_id: int, refresh: bool = False) -> Client:
        if refresh:
            self.memberships.refresh_statuses()
        client = self.uow.clients.get(client_id)
        if client is None:
            raise NotFoundError("Клієнта не знайдено")
        return client

    def create(self, data: ClientIn) -> Client:
        values = data.model_dump()
        values["email"] = str(values["email"]) if values["email"] else None
        client = self.uow.clients.add(Client(**values))
        self.uow.commit()
        return client

    def update(self, client_id: int, data: ClientUpdate | MyClientUpdate) -> Client:
        client = self.get(client_id)
        for key, value in data.model_dump(exclude_unset=True).items():
            if key in ("full_name", "phone", "notes") and value is None:
                continue
            setattr(client, key, str(value) if key == "email" and value else value)
        user = self.uow.users.by_client_id(client_id)
        if user is not None:
            user.full_name = client.full_name
        self.uow.commit()
        return client

    def delete(self, client_id: int) -> None:
        client = self.get(client_id)
        user = self.uow.users.by_client_id(client_id)
        if user is not None:
            self.uow.users.delete(user)
        self.uow.clients.delete(client)
        self.uow.commit()

    def memberships_of(self, client_id: int) -> list[Membership]:
        self.get(client_id)
        return self.memberships.list(client_id=client_id)

    def visits_of(self, client_id: int) -> list[Visit]:
        self.get(client_id)
        return self.uow.visits.on_day(None, client_id)

    def bookings_of(self, client_id: int) -> list[Booking]:
        self.get(client_id)
        return self.uow.bookings.for_client(client_id)

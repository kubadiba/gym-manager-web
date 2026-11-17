"""Domain exceptions. Services raise them; the API layer maps them to HTTP responses.

Keeping HTTP details out of the business layer is a Protected Variations measure (GRASP):
services do not depend on FastAPI.
"""


class DomainError(Exception):
    status_code = 400

    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


class BadRequestError(DomainError):
    status_code = 400


class UnauthorizedError(DomainError):
    status_code = 401


class ForbiddenError(DomainError):
    status_code = 403


class NotFoundError(DomainError):
    status_code = 404


class ConflictError(DomainError):
    status_code = 409

"""Exception handlers and request normalisation — every error becomes ``{"detail": "<укр. текст>"}``."""
from urllib.parse import parse_qsl, urlencode

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.exceptions import DomainError

_FIELD_NAMES = {
    "email": "email",
    "password": "пароль",
    "full_name": "ПІБ",
    "birth_date": "дата народження",
    "phone": "телефон",
    "capacity": "місткість",
    "price": "ціна",
    "start_at": "початок",
    "end_at": "завершення",
    "days": "кількість днів",
    "start_time": "час початку",
    "end_time": "час завершення",
    "weekday": "день тижня",
    "name": "назва",
    "title": "назва",
    "kind": "вид",
    "status": "статус",
    "duration_days": "тривалість (днів)",
    "visits_limit": "кількість відвідувань",
}

_TYPE_MESSAGES = {
    "missing": "обов'язкове поле",
    "string_too_short": "занадто коротке значення",
    "string_too_long": "занадто довге значення",
    "greater_than_equal": "значення замале",
    "less_than_equal": "значення завелике",
    "int_parsing": "має бути цілим числом",
    "float_parsing": "має бути числом",
    "date_from_datetime_parsing": "некоректна дата",
    "date_parsing": "некоректна дата (очікується РРРР-ММ-ДД)",
    "datetime_parsing": "некоректні дата й час",
    "datetime_from_date_parsing": "некоректні дата й час",
    "literal_error": "недопустиме значення",
    "value_error": "некоректне значення",
    "json_invalid": "некоректний JSON",
}

_HTTP_MESSAGES = {
    404: "Ресурс не знайдено",
    405: "Метод не підтримується",
    401: "Необхідна авторизація",
    403: "Доступ заборонено",
}


def _describe(err: dict) -> str:
    loc = [str(x) for x in err.get("loc", ()) if x not in ("body", "query", "path")]
    field = _FIELD_NAMES.get(loc[-1], loc[-1]) if loc else ""
    etype = err.get("type", "")
    if etype == "value_error":
        msg = str(err.get("msg", "")).removeprefix("Value error, ")
        if "email" in msg.lower() and "@" not in msg:
            msg = "некоректна адреса email"
    else:
        msg = _TYPE_MESSAGES.get(etype, "некоректне значення")
    return f"{field}: {msg}" if field else msg


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(DomainError)
    async def _domain(_: Request, exc: DomainError):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        errors = exc.errors()
        text = "; ".join(dict.fromkeys(_describe(e) for e in errors)) or "Некоректні дані"
        return JSONResponse(
            status_code=422,
            content={"detail": f"Некоректні дані — {text}", "errors": [
                {"loc": list(e.get("loc", ())), "msg": _describe(e)} for e in errors
            ]},
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException):
        detail = exc.detail
        if not isinstance(detail, str) or detail.isascii():
            detail = _HTTP_MESSAGES.get(exc.status_code, "Помилка запиту")
        return JSONResponse(status_code=exc.status_code, content={"detail": detail}, headers=exc.headers)


class DropEmptyQueryParamsMiddleware:
    """`?trainer_id=&status=` from HTML forms means "no filter" — drop empty values before validation."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope.get("query_string"):
            pairs = parse_qsl(scope["query_string"].decode("latin-1"), keep_blank_values=True)
            cleaned = [(k, v) for k, v in pairs if v.strip() != ""]
            if len(cleaned) != len(pairs):
                scope = dict(scope)
                scope["query_string"] = urlencode(cleaned).encode("latin-1")
        await self.app(scope, receive, send)

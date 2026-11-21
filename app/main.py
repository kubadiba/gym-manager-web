"""FastAPI application factory."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.errors import DropEmptyQueryParamsMiddleware, register_error_handlers
from app.api.router import api_router
from app.core.config import get_settings
from app.core.database import SessionLocal, create_tables
from app.core.events import EventBus
from app.domain.notifications.observers import register_observers


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    register_observers(EventBus.instance(), SessionLocal)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Фітнес-клуб — інформаційна система",
        description="REST API системи управління фітнес-клубом (курсова робота).",
        version="1.0.0",
        lifespan=lifespan,
    )
    app.add_middleware(DropEmptyQueryParamsMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_error_handlers(app)
    app.include_router(api_router, prefix="/api")

    @app.get("/api/health", tags=["Службові"])
    def health():
        return {"status": "ok"}

    return app


app = create_app()

"""FastAPI application factory (composition root)."""
import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.errors import DropEmptyQueryParamsMiddleware, register_error_handlers
from app.api.router import api_router
from app.core.config import get_settings
from app.core.database import SessionLocal, create_tables
from app.core.events import EventBus
from app.domain.notifications.observers import register_observers
from app.services.scheduler import expiry_check_loop

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    create_tables()
    register_observers(EventBus.instance(), SessionLocal)
    task = None
    if settings.enable_scheduler:
        task = asyncio.create_task(expiry_check_loop(settings.expiry_check_interval_seconds))
    yield
    if task is not None:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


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

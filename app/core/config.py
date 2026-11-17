"""Application configuration.

Pattern: Singleton — the configuration object is created once (``get_settings`` is cached)
and the very same instance is shared by every layer, so all components read consistent
settings (DB URL, JWT secret, scheduler interval) without passing them around manually.
"""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="FITNESS_", env_file=".env", extra="ignore")

    app_name: str = "Fitness Club IS"
    database_url: str = "sqlite:///./fitness.db"
    sql_echo: bool = False

    jwt_secret: str = "fitness-club-dev-secret-key-change-me-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 12

    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    # Background job that looks for expiring memberships (seconds).
    expiry_check_interval_seconds: int = 3600
    enable_scheduler: bool = True


@lru_cache
def get_settings() -> Settings:
    """Return the single shared Settings instance (Singleton access point)."""
    return Settings()

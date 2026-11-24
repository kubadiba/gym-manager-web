"""Club settings stored as key/value rows; defaults used when a key is missing."""
from app.repositories.repositories import SettingRepository

DEFAULT_SETTINGS: dict = {
    "club_name": "FitLife",
    "notify_days_before": 3,
    "open_time": "07:00",
    "close_time": "22:00",
    "notification_channels": ["in_app", "email"],
}


def load_settings(repo: SettingRepository) -> dict:
    stored = repo.get_all()
    return {key: stored.get(key, default) for key, default in DEFAULT_SETTINGS.items()}

from datetime import timedelta
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    data_dir: Path = Path("data")
    """Hier staan de database en de foto's."""

    frontend_dir: Path | None = None
    """De gebouwde app. Zonder deze map serveert de backend alleen de API."""

    session_days: int = 365
    max_photo_mb: int = 10

    photo_storage_gb: float = 10
    """Zoveel plaats mogen alle foto's samen innemen."""

    @property
    def database(self) -> Path:
        return self.data_dir / "split.db"

    @property
    def photos(self) -> Path:
        return self.data_dir / "photos"

    @property
    def session_length(self) -> timedelta:
        return timedelta(days=self.session_days)

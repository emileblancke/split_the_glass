from datetime import timedelta
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    data_dir: Path = Path("data")
    """Hier staan de database en de foto's."""

    frontend_dir: Path | None = None
    """De gebouwde app. Zonder deze map serveert de backend alleen de API."""

    session_days: int = 365

    max_photo_mb: int = Field(default=2, ge=1)
    """Zo groot mag één foto zijn. De app stuurt zelf hoogstens 0,8 MB."""

    max_photos_per_day: int = Field(default=100, ge=1)
    """Zoveel foto's mag één speler nemen in 24 uur."""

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

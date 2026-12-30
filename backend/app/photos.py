import io
import warnings
from pathlib import Path
from threading import Lock
from typing import BinaryIO
from uuid import uuid4

from fastapi import HTTPException
from PIL import Image, ImageOps

# Per versie hoe lang de langste kant mag zijn. Een foto van een gsm wordt zo gemiddeld
# ongeveer 60 kB, de kleine versie voor lijsten 4 kB.
FULL, SMALL = "", "-klein"
SIDES = {FULL: 1280, SMALL: 256}
# In de app is een profielfoto hoogstens 56 punten groot, op een scherpe gsm 168 pixels.
PROFILE_SIDES = {FULL: 320}
QUALITY = 80
# Pillow kijkt naar de inhoud, dus een andere naam helpt niet.
PHOTO_TYPES = ("JPEG", "PNG", "WEBP")
# De app stuurt zelf 960 bij 1280. Elke pixel kost geheugen bij het openen.
MAX_PIXELS = 16_000_000


class PhotoStore:
    """Bewaart foto's als kleine bestanden, samen nooit groter dan de limiet."""

    def __init__(self, folder: Path, gigabytes: float) -> None:
        self.folder = folder
        self.limit = int(gigabytes * 1e9)
        folder.mkdir(parents=True, exist_ok=True)
        self.used = sum(file.stat().st_size for file in folder.iterdir())
        self._lock = Lock()

    def path(self, photo_id: str, version: str = FULL) -> Path:
        return self.folder / f"{photo_id}{version}.webp"

    def small(self, photo_id: str) -> Path:
        """Foto's van voor de kleine versie bestaan alleen in het groot."""
        path = self.path(photo_id, SMALL)
        return path if path.exists() else self.path(photo_id)

    def save(self, upload: BinaryIO, sides: dict[str, int] = SIDES) -> str:
        """Tekent de foto opnieuw. Zo verdwijnen locatie, extra's en rare bestanden."""
        versions = self._redraw(upload, sides)
        size = sum(len(content) for content in versions.values())
        photo_id = uuid4().hex
        with self._lock:
            if self.used + size > self.limit:
                raise HTTPException(
                    507, "De opslag is vol. Er kunnen geen foto's meer bij."
                )
            for version, content in versions.items():
                self.path(photo_id, version).write_bytes(content)
            self.used += size
        return photo_id

    def _redraw(self, upload: BinaryIO, sides: dict[str, int]) -> dict[str, bytes]:
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(upload, formats=PHOTO_TYPES) as image:
                    if image.width * image.height > MAX_PIXELS:
                        raise ValueError("te veel pixels")
                    clean = ImageOps.exif_transpose(image).convert("RGB")
        except Exception:
            # Pillow struikelt op veel manieren over een beschadigd bestand.
            raise HTTPException(
                400, "Deze foto kan niet gelezen worden. Neem een nieuwe."
            ) from None
        versions = {}
        for version, side in sides.items():
            clean.thumbnail((side, side))
            content = io.BytesIO()
            clean.save(content, "WEBP", quality=QUALITY, exif=b"")
            versions[version] = content.getvalue()
        return versions

    def remove(self, photo_id: str) -> None:
        with self._lock:
            for version in SIDES:
                path = self.path(photo_id, version)
                if path.exists():
                    self.used -= path.stat().st_size
                    path.unlink()

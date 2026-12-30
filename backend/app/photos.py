import io
import warnings
from pathlib import Path
from threading import Lock, Semaphore
from typing import BinaryIO
from uuid import uuid4

from fastapi import HTTPException
from PIL import Image, ImageOps

# Een foto van een gsm wordt zo gemiddeld ongeveer 60 kB.
LONGEST_SIDE = 1280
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
        # Hoogstens twee foto's tegelijk verwerken, anders loopt het geheugen vol.
        self._busy = Semaphore(2)

    def path(self, photo_id: str) -> Path:
        return self.folder / f"{photo_id}.webp"

    def save(self, upload: BinaryIO, longest_side: int = LONGEST_SIDE) -> str:
        """Tekent de foto opnieuw. Zo verdwijnen locatie, extra's en rare bestanden."""
        with self._busy:
            small = self._redraw(upload, longest_side)
        photo_id = uuid4().hex
        self._write(self.path(photo_id), small)
        return photo_id

    def _redraw(self, upload: BinaryIO, longest_side: int) -> bytes:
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
        clean.thumbnail((longest_side, longest_side))
        small = io.BytesIO()
        clean.save(small, "WEBP", quality=QUALITY, exif=b"")
        return small.getvalue()

    def _write(self, path: Path, content: bytes) -> None:
        with self._lock:
            if self.used + len(content) > self.limit:
                raise HTTPException(
                    507, "De opslag is vol. Er kunnen geen foto's meer bij."
                )
            path.write_bytes(content)
            self.used += len(content)

    def remove(self, photo_id: str) -> None:
        path = self.path(photo_id)
        with self._lock:
            self.used -= path.stat().st_size
            path.unlink()

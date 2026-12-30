import io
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
# Een foto met alleen ruis laat zich niet verkleinen. Dan telt plaats meer dan mooi.
WORSE_QUALITIES = (50, 20, 1)
MAX_BYTES = 300_000
# De app stuurt zelf 960 bij 1280. Elke pixel kost geheugen bij het openen.
MAX_PIXELS = 4_000_000
# Een JPEG kan zijn beeld in lagen opsturen. Een gewone foto heeft er 1, soms 10. Met
# duizenden lagen duurt het openen van een klein bestand minuten.
MAX_SCANS = 50
SCAN = b"\xff\xda"


def _webp(image: Image.Image) -> bytes:
    content = b""
    for quality in (QUALITY, *WORSE_QUALITIES):
        buffer = io.BytesIO()
        image.save(buffer, "WEBP", quality=quality, exif=b"")
        content = buffer.getvalue()
        if len(content) <= MAX_BYTES:
            break
    return content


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
            content = upload.read()
            if content.count(SCAN) > MAX_SCANS:
                raise ValueError("te veel lagen")
            # Alleen JPEG, want iets anders stuurt de app niet. Pillow kijkt naar de
            # inhoud, dus een andere naam helpt niet.
            with Image.open(io.BytesIO(content), formats=["JPEG"]) as image:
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
            versions[version] = _webp(clean)
        return versions

    def remove(self, photo_id: str) -> None:
        with self._lock:
            for version in SIDES:
                path = self.path(photo_id, version)
                if path.exists():
                    self.used -= path.stat().st_size
                    path.unlink()

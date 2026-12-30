import io
from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import create_app
from app.settings import Settings
from tests.conftest import EDGES, Player, photo_bytes

Join = Callable[[str], Player]


def upload(player: Player, group_id: str, content: bytes, **fields: object):
    return player.http.post(
        f"/groups/{group_id}/glasses",
        data={"brand": "Stella", "line": 0.6, **EDGES, **fields},
        files={"photo": ("photo.jpg", content, "image/jpeg")},
    )


def test_glass_with_photo_lands_in_the_group(join: Join) -> None:
    emile = join("Emile")
    group_id = emile.new_group()
    answer = emile.add_glass(group_id, " Stella ", 0.6)
    assert answer.status_code == 201
    glass = answer.json()
    assert glass["brand"] == "Stella"
    assert glass["line"] == 0.6
    assert (glass["top"], glass["bottom"]) == (0.16, 0.86)
    assert glass["added_by"] == emile.id
    # Zonder tijdzone zou de app er een uur naast zitten.
    assert glass["created_at"].endswith("Z")
    assert emile.http.get(f"/groups/{group_id}").json()["glasses"] == [glass]


def test_brand_keeps_the_spelling_of_the_group(join: Join) -> None:
    emile = join("Emile")
    group_id = emile.new_group()
    emile.add_glass(group_id, "Jupiler")
    assert emile.add_glass(group_id, " jupiler ").json()["brand"] == "Jupiler"


def photo_of(player: Player, url: str):
    return player.http.get(url.removeprefix("/api/v1"))


def test_photo_is_only_for_the_group(join: Join) -> None:
    emile, noor, stranger = join("Emile"), join("Noor"), join("Stan")
    emile.befriend(noor)
    group_id = emile.new_group("Vrijdag", noor)
    url = emile.add_glass(group_id).json()["photo_url"]
    assert url.startswith("/api/v1/photos/")
    shown = photo_of(noor, url)
    assert shown.status_code == 200
    assert shown.headers["content-type"] == "image/webp"
    assert "private" in shown.headers["cache-control"]
    assert photo_of(stranger, url).status_code == 404
    emile.http.post("/auth/logout")
    assert photo_of(emile, url).status_code == 401


def test_photo_becomes_small_and_loses_its_location(
    join: Join, settings: Settings
) -> None:
    exif = Image.Exif()
    exif[0x010F] = "Merk van de gsm"
    emile = join("Emile")
    content = photo_bytes((3000, 4000), exif=exif)
    answer = upload(emile, emile.new_group(), content)
    stored = Image.open(io.BytesIO(photo_of(emile, answer.json()["photo_url"]).content))
    assert stored.format == "WEBP"
    assert stored.size == (960, 1280)
    assert not stored.getexif()
    assert len(list(settings.photos.iterdir())) == 1


@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"geen foto",
        b"<svg></svg>",
        b"%PDF-1.7 een document",
        b"PK\x03\x04 een zipbestand",
        photo_bytes(kind="GIF"),
        photo_bytes(kind="BMP"),
        photo_bytes(kind="TIFF"),
    ],
)
def test_other_files_are_refused(join: Join, settings: Settings, content: bytes) -> None:
    emile = join("Emile")
    answer = upload(emile, emile.new_group(), content)
    assert answer.status_code in (400, 422)
    assert isinstance(answer.json()["detail"], str)
    assert not settings.photos.exists() or not list(settings.photos.iterdir())


def test_far_too_large_upload_is_stopped(join: Join) -> None:
    emile = join("Emile")
    # De app stuurt zelf een paar honderd kB.
    answer = upload(emile, emile.new_group(), b"x" * (3 * 1024 * 1024))
    assert answer.status_code == 413
    assert answer.json()["detail"] == "Deze foto is te groot."


@pytest.mark.parametrize("kind", ["JPEG", "PNG", "WEBP"])
def test_photos_are_accepted(join: Join, kind: str) -> None:
    emile = join("Emile")
    answer = upload(emile, emile.new_group(), photo_bytes(kind=kind))
    assert answer.status_code == 201


@pytest.mark.parametrize(
    "fields",
    [
        {"line": 1.2},
        {"line": -0.1},
        {"line": "nan"},
        {"top": 0.9, "bottom": 0.2},
        {"brand": "  "},
        {"brand": "x" * 41},
    ],
)
def test_impossible_measurements_are_refused(
    join: Join, fields: dict[str, object]
) -> None:
    emile = join("Emile")
    group_id = emile.new_group()
    answer = upload(emile, group_id, photo_bytes(), **fields)
    assert answer.status_code == 422
    assert isinstance(answer.json()["detail"], str)
    assert emile.http.get(f"/groups/{group_id}").json()["glasses"] == []


def test_a_made_up_photo_name_leads_nowhere(join: Join) -> None:
    emile = join("Emile")
    for name in ("x", "..%2F..%2Fsplit.db", "%2Fetc%2Fpasswd"):
        assert emile.http.get(f"/photos/{name}").status_code == 404


def test_full_storage_takes_no_more_photos(settings: Settings) -> None:
    emile = Player(create_app(settings), "Emile")
    group_id = emile.new_group()
    glass = emile.add_glass(group_id).json()
    size = next(settings.photos.iterdir()).stat().st_size

    # Ook na een herstart telt mee wat er al staat. Er is nog plaats voor één foto.
    room_for_two = settings.model_copy(update={"photo_storage_gb": size * 2.5 / 1e9})
    emile.http = TestClient(
        create_app(room_for_two),
        base_url="https://split.example.com/api/v1",
        cookies=emile.http.cookies,
    )
    assert emile.split(group_id, glass["id"], 0.5).status_code == 201
    full = emile.split(group_id, glass["id"], 0.6)
    assert full.status_code == 507
    assert full.json()["detail"] == "De opslag is vol. Er kunnen geen foto's meer bij."
    assert len(list(settings.photos.iterdir())) == 2
    assert len(emile.http.get(f"/groups/{group_id}/splits").json()) == 1
    # Wat er staat, blijft staan.
    assert photo_of(emile, glass["photo_url"]).status_code == 200

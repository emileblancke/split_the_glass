import io
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

import pytest
from PIL import Image

from app.main import create_app
from app.settings import Settings
from tests.conftest import Player, photo_bytes

Join = Callable[[str], Player]


def set_photo(player: Player, content: bytes | None = None):
    photo = content if content is not None else photo_bytes((640, 640))
    return player.http.post(
        "/auth/me/photo", files={"photo": ("photo.jpg", photo, "image/jpeg")}
    )


def photo_of(player: Player, url: str):
    return player.http.get(url.removeprefix("/api/v1"))


def test_new_player_has_no_photo(join: Join) -> None:
    assert join("Emile").http.get("/auth/me").json()["photo_url"] is None


def test_photo_shows_everywhere_the_player_does(join: Join) -> None:
    emile, noor = join("Emile"), join("Noor")
    answer = set_photo(emile)
    assert answer.status_code == 200
    url = answer.json()["photo_url"]
    assert emile.http.get("/auth/me").json()["photo_url"] == url

    assert noor.http.get(f"/users/by-code/{emile.code}").json()["photo_url"] == url
    added = noor.http.post("/friends", json={"code": emile.code}).json()
    assert added["photo_url"] == url
    assert noor.http.get("/friends").json()[0]["photo_url"] == url
    group_id = noor.new_group("Vrijdag", emile)
    members = noor.http.get(f"/groups/{group_id}").json()["members"]
    assert [member["photo_url"] for member in members] == [None, url]
    overview = noor.http.get("/groups").json()[0]["members"]
    assert [member["photo_url"] for member in overview] == [None, url]
    assert photo_of(noor, url).status_code == 200


def test_photo_is_small_and_only_for_who_is_logged_in(join: Join) -> None:
    emile = join("Emile")
    url = set_photo(emile, photo_bytes((1200, 1200))).json()["photo_url"]
    stored = Image.open(io.BytesIO(photo_of(emile, url).content))
    assert (stored.format, stored.size) == ("WEBP", (320, 320))
    emile.http.post("/auth/logout")
    assert photo_of(emile, url).status_code == 401


def test_new_photo_replaces_the_old_one(join: Join, settings: Settings) -> None:
    emile = join("Emile")
    old = set_photo(emile).json()["photo_url"]
    new = set_photo(emile).json()["photo_url"]
    assert old != new
    assert photo_of(emile, old).status_code == 404
    assert len(list(settings.photos.iterdir())) == 1


def test_photo_can_be_removed(join: Join, settings: Settings) -> None:
    emile = join("Emile")
    url = set_photo(emile).json()["photo_url"]
    for _ in range(2):
        answer = emile.http.delete("/auth/me/photo")
        assert (answer.status_code, answer.json()["photo_url"]) == (200, None)
    assert photo_of(emile, url).status_code == 404
    assert not list(settings.photos.iterdir())


@pytest.mark.parametrize("content", [b"", b"<svg></svg>", photo_bytes(kind="GIF")])
def test_other_files_are_refused(join: Join, content: bytes) -> None:
    emile = join("Emile")
    url = set_photo(emile).json()["photo_url"]
    assert set_photo(emile, content).status_code in (400, 422)
    # Je oude foto blijft staan.
    assert emile.http.get("/auth/me").json()["photo_url"] == url
    assert photo_of(emile, url).status_code == 200


def test_two_new_photos_at_the_same_time_leave_one(
    join: Join, settings: Settings
) -> None:
    emile = join("Emile")
    set_photo(emile)
    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(lambda _: set_photo(emile), range(8)))
    assert {answer.status_code for answer in answers} == {200}
    url = emile.http.get("/auth/me").json()["photo_url"]
    assert [file.stem for file in settings.photos.iterdir()] == [url.split("/")[-1]]


def test_profile_photos_count_for_the_daily_limit(settings: Settings) -> None:
    app = create_app(settings.model_copy(update={"max_photos_per_day": 1}))
    emile = Player(app, "Emile")
    assert set_photo(emile).status_code == 200
    assert set_photo(emile).status_code == 429

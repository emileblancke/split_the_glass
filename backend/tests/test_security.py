"""Aanvallen die de veiligheidscontrole vond. Elke test speelt er één na."""

import io
import os
import struct
import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.main import create_app
from app.security import Throttle, visitor_key
from app.settings import Settings
from tests.conftest import Join, Player, browser, photo_bytes


def jpeg_with_many_scans(count: int) -> bytes:
    """Een kleine foto die Pillow duizenden keren opnieuw laat rekenen."""
    whole = photo_bytes((1200, 1600), progressive=True)
    start = whole.rindex(b"\xff\xda")
    scan = bytearray(whole[start:-2])
    length = struct.unpack(">H", scan[2:4])[0]
    scan[2 + length - 3 : 2 + length] = bytes([1, 63, 0x10])
    return whole[:-2] + bytes(scan) * count + b"\xff\xd9"


def test_photo_that_takes_minutes_to_open_is_refused(join: Join) -> None:
    emile = join("Emile")
    group_id = emile.new_group()
    start = time.monotonic()
    answer = emile.upload(group_id, jpeg_with_many_scans(3000))
    assert answer.status_code == 400
    assert time.monotonic() - start < 1
    ordinary = photo_bytes((1200, 1600), progressive=True)
    assert emile.upload(group_id, ordinary).status_code == 201


def noise() -> bytes:
    photo = io.BytesIO()
    Image.frombytes("RGB", (960, 1280), os.urandom(960 * 1280 * 3)).save(
        photo, "JPEG", quality=70
    )
    return photo.getvalue()


def test_noise_does_not_fill_the_storage(join: Join, settings: Settings) -> None:
    emile = join("Emile")
    emile.upload(emile.new_group(), noise())
    assert sum(file.stat().st_size for file in settings.photos.iterdir()) < 400_000


@pytest.mark.parametrize(
    ("one", "other", "same"),
    [
        ("2a02:a03f:1:2::1", "2a02:a03f:1:2:ffff::9", True),
        ("2a02:a03f:1:2::1", "2a02:a03f:1:3::1", False),
        ("81.82.1.1", "81.82.1.2", False),
        ("::ffff:81.82.1.1", "81.82.1.1", True),
        ("::ffff:81.82.1.1", "::ffff:81.82.1.2", False),
    ],
)
def test_one_connection_is_one_visitor(one: str, other: str, same: bool) -> None:
    assert (visitor_key(one) == visitor_key(other)) is same


def test_a_new_ipv6_address_gives_no_new_guesses(join: Join, http: TestClient) -> None:
    emile = join("Emile")
    codes = [
        http.post(
            "/auth/login",
            json={"email": emile.email, "password": "raad"},
            headers={"cf-connecting-ip": f"2a02:a03f:1:2::{i:x}"},
        ).status_code
        for i in range(1, 12)
    ]
    assert codes == [401] * 10 + [429]


def test_many_accounts_on_one_connection_share_a_photo_limit(settings: Settings) -> None:
    app = create_app(settings.model_copy(update={"max_photos_per_day": 1}))
    codes = []
    for name in "ABCDEFG":
        player = Player(app, name)
        codes.append(player.add_glass(player.new_group()).status_code)
    assert codes == [201] * 5 + [429] * 2


def test_throttle_stays_fast_with_many_visitors() -> None:
    throttle = Throttle(limit=10, seconds=60)
    for i in range(50_000):
        throttle.allow(str(i))
    start = time.monotonic()
    for _ in range(200):
        throttle.allow("sleutel")
    assert time.monotonic() - start < 0.2


def test_throttle_forgets_who_stopped_trying(monkeypatch: pytest.MonkeyPatch) -> None:
    now = [1000.0]
    monkeypatch.setattr("app.security.time.monotonic", lambda: now[0])
    throttle = Throttle(limit=1, seconds=90)
    assert [throttle.allow("a"), throttle.allow("a")] == [True, False]
    now[0] += 91
    assert throttle.allow("b")
    assert list(throttle._attempts) == ["b"]
    assert throttle.allow("a")


def test_nobody_makes_groups_without_end(app: FastAPI, join: Join) -> None:
    app.state.new_groups.limit = 2
    emile = join("Emile")
    emile.new_group()
    emile.new_group()
    answer = emile.http.post("/groups", json={"name": "Drie", "member_ids": []})
    assert answer.status_code == 429


def test_a_new_id_shuts_the_door_for_who_has_the_old_one(join: Join) -> None:
    emile, stranger = join("Emile"), join("Stan")
    fresh = emile.http.post("/auth/me/code").json()["code"]
    assert fresh != emile.code
    old = stranger.http.post("/friends", json={"code": emile.code})
    assert old.status_code == 404
    assert stranger.http.post("/friends", json={"code": fresh}).status_code == 200


def test_logging_out_everywhere_ends_the_session_on_a_lost_phone(
    app: FastAPI, join: Join
) -> None:
    emile, noor = join("Emile"), join("Noor")
    lost = browser(app)
    lost.post("/auth/login", json={"email": emile.email, "password": "lekker-pintje"})
    assert lost.get("/auth/me").status_code == 200
    assert emile.http.delete("/auth/sessions").status_code == 204
    assert emile.http.get("/auth/me").status_code == 401
    assert lost.get("/auth/me").status_code == 401
    assert noor.http.get("/auth/me").status_code == 200


def test_logging_out_empties_the_photo_cache_of_the_browser(join: Join) -> None:
    emile = join("Emile")
    answer = emile.http.post("/auth/logout")
    assert answer.headers["clear-site-data"] == '"cache"'


def test_errors_in_the_log_hold_no_personal_data(app: FastAPI) -> None:
    assert app.state.engine.hide_parameters

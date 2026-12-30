"""Drukte op een goede avond, en mensen met slechte bedoelingen."""

import shutil
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.db import open_database
from app.main import create_app
from app.security import Throttle
from app.settings import Settings
from tests.conftest import BACKEND, EDGES, Player, photo_bytes

Join = Callable[[str], Player]


def upload(player: Player, group_id: str, content: bytes):
    return player.http.post(
        f"/groups/{group_id}/glasses",
        data={"brand": "Stella", "line": 0.6, **EDGES},
        files={"photo": ("photo.jpg", content, "image/jpeg")},
    )


def test_more_people_at_once_than_a_standard_pool_can_take(settings: Settings) -> None:
    engine = open_database(settings.database)
    connections = [engine.connect() for _ in range(60)]
    for connection in connections:
        connection.close()
    engine.dispose()


def test_only_a_photo_may_be_large(app: FastAPI) -> None:
    http = TestClient(app, base_url="https://split.example.com/api/v1")
    body = '{"email": [' + "[]," * 100_000 + "[]]}"
    answer = http.post(
        "/auth/login", content=body, headers={"content-type": "application/json"}
    )
    assert answer.status_code == 413
    assert answer.json()["detail"] == "Dit bericht is te groot."


def test_small_file_with_a_huge_picture_is_refused(join: Join) -> None:
    emile = join("Emile")
    content = photo_bytes((5000, 5000), "PNG")
    assert len(content) < 200_000
    assert upload(emile, emile.new_group(), content).status_code == 400


def test_photo_with_damaged_details_gives_a_clear_message(join: Join) -> None:
    emile = join("Emile")
    exif = Image.Exif()
    exif[0x0112] = 6
    exif[0x010F] = "Merk"
    content = bytearray(photo_bytes(exif=exif.tobytes()))
    # Eén verkeerde byte in de naam van het eerste veld, en Pillow struikelt.
    content[content.index(b"Exif\0\0") + 6 + 11] = 0
    answer = upload(emile, emile.new_group(), bytes(content))
    assert answer.status_code == 400
    assert answer.json()["detail"].startswith("Deze foto kan niet gelezen worden.")


def test_strange_member_id_is_refused(join: Join) -> None:
    answer = join("Emile").http.post(
        "/groups",
        content=b'{"name": "x", "member_ids": ["\\ud800"]}',
        headers={"content-type": "application/json"},
    )
    assert answer.status_code == 422


def test_guessing_with_other_addresses_is_stopped_too(app: FastAPI) -> None:
    app.state.login_attempts.limit = 3
    http = TestClient(app, base_url="https://split.example.com/api/v1")
    codes = [
        http.post(
            "/auth/login", json={"email": f"{i}@example.com", "password": "raad"}
        ).status_code
        for i in range(4)
    ]
    assert codes == [401] * 3 + [429]


def test_logging_in_often_is_not_guessing(join: Join) -> None:
    emile = join("Emile")
    right = {"email": emile.email, "password": "lekker-pintje"}
    codes = {emile.http.post("/auth/login", json=right).status_code for _ in range(12)}
    assert codes == {200}


def test_photos_per_day_is_a_setting(monkeypatch: pytest.MonkeyPatch) -> None:
    assert Settings().max_photos_per_day == 100
    monkeypatch.setenv("MAX_PHOTOS_PER_DAY", "25")
    assert Settings().max_photos_per_day == 25


def test_each_player_has_a_number_of_photos_per_day(settings: Settings) -> None:
    app = create_app(settings.model_copy(update={"max_photos_per_day": 2}))
    emile, noor = Player(app, "Emile"), Player(app, "Noor")
    emile.befriend(noor)
    group_id = emile.new_group("Vrijdag", noor)
    glass_id = emile.add_glass(group_id).json()["id"]
    assert emile.split(group_id, glass_id, 0.5).status_code == 201
    answer = emile.split(group_id, glass_id, 0.5)
    assert answer.status_code == 429
    assert answer.json()["detail"] == (
        "Je hebt vandaag al 2 foto's genomen. Morgen kan je er weer nemen."
    )
    assert noor.split(group_id, glass_id, 0.5).status_code == 201


def test_brand_with_accents_counts_once(join: Join) -> None:
    emile = join("Emile")
    group_id = emile.new_group()
    emile.add_glass(group_id, "LÖWENBRÄU")
    assert emile.add_glass(group_id, "Löwenbräu").json()["brand"] == "LÖWENBRÄU"


def test_throttle_holds_when_everyone_tries_at_once() -> None:
    throttle = Throttle(limit=10, seconds=60)
    with ThreadPoolExecutor(16) as pool:
        allowed = list(pool.map(lambda _: throttle.allow("sleutel"), range(400)))
    assert allowed.count(True) == 10


@pytest.mark.parametrize("email", ["cafe\u0301@example.com", "a@xn--bcher-kva.example"])
def test_who_can_register_can_also_log_in(app: FastAPI, email: str) -> None:
    http = TestClient(app, base_url="https://split.example.com/api/v1")
    account = {"name": "Emile", "email": email, "password": "lekker-pintje"}
    assert http.post("/auth/register", json=account).status_code == 201
    assert http.post("/auth/login", json=account).status_code == 200


CHANGE_USERS = """
import sqlalchemy as sa
from alembic import op

revision = "proef"
down_revision = "{latest}"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as table:
        table.alter_column("name", existing_type=sa.String(), nullable=True)
"""


def test_a_later_migration_works_on_a_filled_database(
    settings: Settings, tmp_path: Path
) -> None:
    emile = Player(create_app(settings), "Emile")
    emile.new_group()
    migrations = tmp_path / "migrations"
    shutil.copytree(BACKEND / "migrations", migrations)
    config = Config(BACKEND / "alembic.ini")
    config.attributes["data_dir"] = settings.data_dir
    config.set_main_option("script_location", str(migrations))
    latest = ScriptDirectory.from_config(config).get_current_head()
    (migrations / "versions" / "proef.py").write_text(CHANGE_USERS.format(latest=latest))
    command.upgrade(config, "head")

    with open_database(settings.database).connect() as connection:
        assert connection.exec_driver_sql("PRAGMA foreign_key_check").all() == []
    again = Player.__new__(Player)
    again.http = TestClient(
        create_app(settings),
        base_url="https://split.example.com/api/v1",
        cookies=emile.http.cookies,
    )
    assert [group["name"] for group in again.http.get("/groups").json()] == ["Vrijdag"]

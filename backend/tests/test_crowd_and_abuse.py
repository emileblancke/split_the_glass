"""Drukte op een goede avond, en mensen met slechte bedoelingen."""

import shutil
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event

import pytest
from alembic import command
from alembic.script import ScriptDirectory
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.db import open_database
from app.main import create_app
from app.security import Throttle
from app.settings import Settings
from tests.conftest import BACKEND, Join, Player, alembic_config, browser, photo_bytes


def test_more_people_at_once_than_a_standard_pool_can_take(settings: Settings) -> None:
    engine = open_database(settings.database)
    connections = [engine.connect() for _ in range(60)]
    for connection in connections:
        connection.close()
    engine.dispose()


def test_only_a_photo_may_be_large(http: TestClient) -> None:
    body = '{"email": [' + "[]," * 100_000 + "[]]}"
    answer = http.post(
        "/auth/login", content=body, headers={"content-type": "application/json"}
    )
    assert answer.status_code == 413
    # De afzender kiest zelf welk type hij opgeeft, dus dat mag niet uitmaken.
    answer = http.post(
        "/auth/login",
        content=body,
        headers={"content-type": "multipart/form-data; boundary=x"},
    )
    assert answer.status_code == 413


def test_a_queue_of_photos_or_logins_does_not_stop_the_rest(
    app: FastAPI, monkeypatch: pytest.MonkeyPatch
) -> None:
    """FastAPI heeft veertig threads. Wie op zijn beurt wacht, mag er geen bezetten."""
    emile = Player(app, "Emile")
    app.state.login_attempts.limit = 1000
    go = Event()

    def slow(*_args: object) -> bool:
        go.wait(20)
        return False

    monkeypatch.setattr("app.routes.accounts.password_matches", slow)
    with browser(app) as http, ThreadPoolExecutor(60) as pool:
        logins = [
            pool.submit(
                http.post,
                "/auth/login",
                json={"email": f"{i}@example.com", "password": "raad"},
            )
            for i in range(50)
        ]
        time.sleep(0.5)
        me = pool.submit(http.get, "/auth/me", headers={"cookie": cookie_of(emile)})
        try:
            assert me.result(timeout=5).status_code == 200
        finally:
            go.set()
        assert {login.result().status_code for login in logins} == {401}


def cookie_of(player: Player) -> str:
    return "; ".join(f"{name}={value}" for name, value in player.http.cookies.items())


def test_small_file_with_a_huge_picture_is_refused(join: Join) -> None:
    emile = join("Emile")
    content = photo_bytes((5000, 5000), "PNG")
    assert len(content) < 200_000
    assert emile.upload(emile.new_group(), content).status_code == 400


def test_photo_with_damaged_details_gives_a_clear_message(join: Join) -> None:
    emile = join("Emile")
    exif = Image.Exif()
    exif[0x0112] = 6
    exif[0x010F] = "Merk"
    content = bytearray(photo_bytes(exif=exif.tobytes()))
    # Eén verkeerde byte in de naam van het eerste veld, en Pillow struikelt.
    content[content.index(b"Exif\0\0") + 6 + 11] = 0
    answer = emile.upload(emile.new_group(), bytes(content))
    assert answer.status_code == 400
    assert answer.json()["detail"].startswith("Deze foto kan niet gelezen worden.")


def test_strange_member_id_is_refused(join: Join) -> None:
    answer = join("Emile").http.post(
        "/groups",
        content=b'{"name": "x", "member_ids": ["\\ud800"]}',
        headers={"content-type": "application/json"},
    )
    assert answer.status_code == 422


def test_guessing_with_other_addresses_is_stopped_too(
    app: FastAPI, http: TestClient
) -> None:
    app.state.login_attempts.limit = 3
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
def test_who_can_register_can_also_log_in(http: TestClient, email: str) -> None:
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
    config = alembic_config(settings.data_dir)
    config.set_main_option("script_location", str(migrations))
    latest = ScriptDirectory.from_config(config).get_current_head()
    (migrations / "versions" / "proef.py").write_text(CHANGE_USERS.format(latest=latest))
    command.upgrade(config, "head")

    with open_database(settings.database).connect() as connection:
        assert connection.exec_driver_sql("PRAGMA foreign_key_check").all() == []
    again = browser(create_app(settings), cookies=emile.http.cookies)
    assert [group["name"] for group in again.get("/groups").json()] == ["Vrijdag"]


BROKEN = """
import sqlalchemy as sa
from alembic import op

revision = "stuk"
down_revision = "{latest}"


def upgrade() -> None:
    op.add_column("users", sa.Column("half", sa.String()))
    raise RuntimeError("stroom uit")
"""


def test_a_failed_migration_changes_nothing(
    join: Join, settings: Settings, tmp_path: Path
) -> None:
    """Anders lukt ook de herstelde migratie niet meer, en start de app nooit meer op."""
    join("Emile")
    migrations = tmp_path / "migrations"
    shutil.copytree(BACKEND / "migrations", migrations)
    config = alembic_config(settings.data_dir)
    config.set_main_option("script_location", str(migrations))
    latest = ScriptDirectory.from_config(config).get_current_head()
    broken = migrations / "versions" / "stuk.py"
    broken.write_text(BROKEN.format(latest=latest))
    with pytest.raises(RuntimeError, match="stroom uit"):
        command.upgrade(config, "head")
    with sqlite3.connect(settings.database) as database:
        columns = [row[1] for row in database.execute("PRAGMA table_info(users)")]
        version = database.execute("SELECT version_num FROM alembic_version").fetchone()
    assert "half" not in columns
    assert version == (latest,)

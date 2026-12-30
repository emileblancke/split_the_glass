import io
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.main import create_app
from app.settings import Settings

BACKEND = Path(__file__).parent.parent
EDGES = {"top": 0.16, "bottom": 0.86}


def alembic_config(data_dir: Path) -> Config:
    config = Config(BACKEND / "alembic.ini")
    config.attributes["data_dir"] = data_dir
    return config


def browser(app: FastAPI, **options: Any) -> TestClient:
    return TestClient(app, base_url="https://split.example.com/api/v1", **options)


@pytest.fixture(scope="session")
def empty_database(tmp_path_factory: pytest.TempPathFactory) -> bytes:
    """Eén keer migreren, elke test begint met een kopie."""
    folder = tmp_path_factory.mktemp("leeg")
    command.upgrade(alembic_config(folder), "head")
    return (folder / "split.db").read_bytes()


@pytest.fixture
def settings(tmp_path: Path, empty_database: bytes) -> Settings:
    (tmp_path / "split.db").write_bytes(empty_database)
    return Settings(data_dir=tmp_path)


@pytest.fixture
def app(settings: Settings) -> FastAPI:
    return create_app(settings)


def photo_bytes(size: tuple[int, int] = (60, 80), kind: str = "JPEG", **options) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, "#dba63a").save(buffer, kind, **options)
    return buffer.getvalue()


class Player:
    """Een speler met een eigen browser."""

    def __init__(self, app: FastAPI, name: str) -> None:
        self.http = browser(app)
        self.email = f"{name.lower()}@example.com"
        answer = self.http.post(
            "/auth/register",
            json={"name": name, "email": self.email, "password": "lekker-pintje"},
        )
        assert answer.status_code == 201, answer.text
        self.me = answer.json()
        self.id = self.me["id"]
        self.code = self.me["code"]

    def befriend(self, other: Player) -> None:
        assert self.http.post("/friends", json={"code": other.code}).status_code == 200

    def new_group(self, name: str = "Vrijdag", *members: Player) -> str:
        answer = self.http.post(
            "/groups", json={"name": name, "member_ids": [m.id for m in members]}
        )
        assert answer.status_code == 201, answer.text
        return answer.json()["id"]

    def upload(self, group_id: str, content: bytes, **fields: object):
        return self.http.post(
            f"/groups/{group_id}/glasses",
            data={"brand": "Stella", "line": 0.6, **EDGES, **fields},
            files={"photo": ("photo.jpg", content, "image/jpeg")},
        )

    def add_glass(self, group_id: str, brand: str = "Stella", line: float = 0.6):
        return self.upload(group_id, photo_bytes(), brand=brand, line=line)

    def photo(self, url: str):
        return self.http.get(url.removeprefix("/api/v1"))

    def split(self, group_id: str, glass_id: str, level: float, adjusted: bool = False):
        return self.http.post(
            f"/groups/{group_id}/splits",
            data={
                "glass_id": glass_id,
                "level": level,
                "adjusted": str(adjusted).lower(),
                **EDGES,
            },
            files={"photo": ("photo.jpg", photo_bytes(), "image/jpeg")},
        )


Join = Callable[[str], Player]


@pytest.fixture
def http(app: FastAPI) -> TestClient:
    return browser(app)


@pytest.fixture
def join(app: FastAPI) -> Join:
    return lambda name: Player(app, name)

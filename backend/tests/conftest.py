import io
from collections.abc import Callable
from pathlib import Path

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


def migrate(data_dir: Path) -> None:
    config = Config(BACKEND / "alembic.ini")
    config.attributes["data_dir"] = data_dir
    command.upgrade(config, "head")


@pytest.fixture(scope="session")
def empty_database(tmp_path_factory: pytest.TempPathFactory) -> bytes:
    """Eén keer migreren, elke test begint met een kopie."""
    folder = tmp_path_factory.mktemp("leeg")
    migrate(folder)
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
        self.http = TestClient(app, base_url="https://split.example.com/api/v1")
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

    def add_glass(self, group_id: str, brand: str = "Stella", line: float = 0.6):
        return self.http.post(
            f"/groups/{group_id}/glasses",
            data={"brand": brand, "line": line, **EDGES},
            files={"photo": ("photo.jpg", photo_bytes(), "image/jpeg")},
        )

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


@pytest.fixture
def join(app: FastAPI) -> Callable[[str], Player]:
    return lambda name: Player(app, name)

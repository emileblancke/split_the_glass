from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings
from tests.conftest import BACKEND, Player


@pytest.fixture
def site(settings: Settings, tmp_path: Path) -> TestClient:
    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text("<title>Split the Glass</title>")
    (folder / "sw.js").write_text("// service worker")
    (folder / "assets" / "index-abc.js").write_text("// app")
    app = create_app(settings.model_copy(update={"frontend_dir": folder}))
    return TestClient(app, base_url="https://split.example.com")


@pytest.mark.parametrize("path", ["/", "/groepen", "/vriend/K7QM3XRT", "/profiel"])
def test_every_screen_opens_the_app(site: TestClient, path: str) -> None:
    answer = site.get(path)
    assert answer.status_code == 200
    assert "<title>Split the Glass</title>" in answer.text
    # Anders blijft iemand na een update op de oude versie hangen.
    # Zonder "private" laat Cloudflare browsers de oude versie urenlang bewaren.
    assert answer.headers["cache-control"] == "private, no-cache"


def test_built_files_are_kept_but_the_service_worker_is_not(site: TestClient) -> None:
    built = site.get("/assets/index-abc.js")
    assert "immutable" in built.headers["cache-control"]
    assert site.get("/sw.js").headers["cache-control"] == "private, no-cache"


@pytest.mark.parametrize("path", ["/api/v1/bestaat-niet", "/assets/oud-123.js"])
def test_missing_things_are_not_answered_with_the_app(
    site: TestClient, path: str
) -> None:
    answer = site.get(path)
    assert answer.status_code == 404
    assert "<title>" not in answer.text


def test_site_cannot_be_framed_and_api_is_never_cached(site: TestClient) -> None:
    home = site.get("/")
    assert home.headers["content-security-policy"] == "frame-ancestors 'none'"
    assert home.headers["x-content-type-options"] == "nosniff"
    assert site.get("/api/v1/auth/me").headers["cache-control"] == "no-store"


def test_health(site: TestClient) -> None:
    assert site.get("/health").json() == {"status": "ok"}


def test_migrations_match_the_models(settings: Settings) -> None:
    config = Config(BACKEND / "alembic.ini")
    config.attributes["data_dir"] = settings.data_dir
    command.check(config)


def test_many_people_at_once(app) -> None:
    emile, noor = Player(app, "Emile"), Player(app, "Noor")
    with ThreadPoolExecutor(8) as pool:
        friends = [
            pool.submit(one.http.post, "/friends", json={"code": other.code})
            for one, other in [(emile, noor), (noor, emile)] * 8
        ]
    assert {f.result().status_code for f in friends} == {200}
    group_id = emile.new_group("Vrijdag", noor)
    glass_id = emile.add_glass(group_id).json()["id"]
    with ThreadPoolExecutor(8) as pool:
        splits = [
            pool.submit(player.split, group_id, glass_id, 0.5)
            for player in (emile, noor) * 10
        ]
    assert {s.result().status_code for s in splits} == {201}
    assert len(emile.http.get(f"/groups/{group_id}/splits").json()) == 20

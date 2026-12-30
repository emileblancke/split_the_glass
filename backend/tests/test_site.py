from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from alembic import command
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings
from tests.conftest import Player, alembic_config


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
    policy = home.headers["content-security-policy"]
    assert "default-src 'self'" in policy
    assert "frame-ancestors 'none'" in policy
    assert "camera=(self)" in home.headers["permissions-policy"]
    assert home.headers["x-content-type-options"] == "nosniff"
    assert site.get("/api/v1/auth/me").headers["cache-control"] == "no-store"


def test_only_https_behind_the_tunnel(site: TestClient) -> None:
    assert "max-age" in site.get("/").headers["strict-transport-security"]
    answer = site.get(
        "http://split.example.com/vriend/K7QM3XRT?a=1",
        headers={"x-forwarded-proto": "http"},
        follow_redirects=False,
    )
    assert answer.status_code == 308
    assert answer.headers["location"] == "https://split.example.com/vriend/K7QM3XRT?a=1"
    # Op je eigen computer staat er niets voor de app, dan mag gewone http.
    local = site.get("http://localhost/", follow_redirects=False)
    assert local.status_code == 200
    assert "strict-transport-security" not in local.headers


@pytest.mark.parametrize("path", ["/api/docs", "/api/openapi.json"])
def test_api_docs_are_not_online(site: TestClient, path: str) -> None:
    """Die pagina laadt een script van een andere site, op het adres van de app."""
    assert site.get(path).status_code == 404


def test_health(site: TestClient) -> None:
    assert site.get("/health").json() == {"status": "ok"}


def test_migrations_match_the_models(settings: Settings) -> None:
    command.check(alembic_config(settings.data_dir))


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
    assert len(emile.http.get(f"/groups/{group_id}/splits").json()["splits"]) == 20

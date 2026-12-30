import sqlite3
from datetime import timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.models import now
from app.settings import Settings

EMILE = {
    "name": " Emile ",
    "email": "Emile@Example.com",
    "password": "lekker-pintje",
}


@pytest.fixture
def http(app: FastAPI) -> TestClient:
    return TestClient(app, base_url="https://split.example.com/api/v1")


def test_new_account_is_logged_in(http: TestClient) -> None:
    answer = http.post("/auth/register", json=EMILE)
    assert answer.status_code == 201
    me = answer.json()
    assert me["name"] == "Emile"
    assert me["email"] == "emile@example.com"
    assert len(me["code"]) == 8
    assert set(me) == {"id", "name", "email", "code", "photo_url"}
    assert http.get("/auth/me").json() == me


def test_without_login_everything_is_closed(http: TestClient) -> None:
    for path in ("/auth/me", "/friends", "/groups", "/groups/x", "/splits/best"):
        answer = http.get(path)
        assert answer.status_code == 401, path
        assert answer.json()["detail"] == "Je bent niet ingelogd."


def test_cookie_is_long_lived_and_out_of_reach(http: TestClient) -> None:
    cookie = http.post("/auth/register", json=EMILE).headers["set-cookie"].lower()
    assert "max-age=31536000" in cookie
    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert "secure" in cookie


def test_cookie_also_works_on_a_local_http_address(app: FastAPI) -> None:
    http = TestClient(app, base_url="http://localhost:8020/api/v1")
    cookie = http.post("/auth/register", json=EMILE).headers["set-cookie"].lower()
    assert "secure" not in cookie
    assert http.get("/auth/me").status_code == 200


def test_same_email_twice(http: TestClient) -> None:
    http.post("/auth/register", json=EMILE)
    answer = http.post("/auth/register", json={**EMILE, "email": "EMILE@example.com"})
    assert answer.status_code == 409
    assert answer.json()["detail"] == "Er bestaat al een account met dit e-mailadres."


def test_login_and_logout(http: TestClient) -> None:
    http.post("/auth/register", json=EMILE)
    assert http.post("/auth/logout").status_code == 204
    assert http.get("/auth/me").status_code == 401
    login = {"email": " EMILE@example.com ", "password": EMILE["password"]}
    assert http.post("/auth/login", json=login).status_code == 200
    assert http.get("/auth/me").json()["name"] == "Emile"


def test_logout_ends_the_session_on_the_server(http: TestClient) -> None:
    http.post("/auth/register", json=EMILE)
    cookies = dict(http.cookies)
    http.post("/auth/logout")
    http.cookies.update(cookies)
    assert http.get("/auth/me").status_code == 401


@pytest.mark.parametrize("email", ["emile@example.com", "niemand@example.com"])
def test_wrong_login_never_says_what_is_wrong(http: TestClient, email: str) -> None:
    http.post("/auth/register", json=EMILE)
    answer = http.post("/auth/login", json={"email": email, "password": "fout"})
    assert answer.status_code == 401
    assert answer.json()["detail"] == "Dit e-mailadres of wachtwoord klopt niet."


def test_guessing_passwords_is_stopped(http: TestClient) -> None:
    http.post("/auth/register", json=EMILE)
    guess = {"email": "emile@example.com", "password": "fout"}
    codes = [http.post("/auth/login", json=guess).status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]
    right = {**guess, "password": EMILE["password"]}
    assert http.post("/auth/login", json=right).status_code == 429
    # Iemand op een ander netwerk heeft daar geen last van.
    elsewhere = {"cf-connecting-ip": "203.0.113.9"}
    assert http.post("/auth/login", json=right, headers=elsewhere).status_code == 200


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"password": "kort"}, "Kies een wachtwoord van minstens 8 tekens."),
        ({"email": "geen-adres"}, "Vul een geldig e-mailadres in."),
        ({"name": "  "}, "Vul een naam van 1 tot 40 tekens in."),
    ],
)
def test_wrong_input_is_explained_in_dutch(
    http: TestClient, change: dict[str, str], message: str
) -> None:
    answer = http.post("/auth/register", json={**EMILE, **change})
    assert answer.status_code == 422
    assert answer.json()["detail"] == message


def test_database_holds_no_readable_secrets(http: TestClient, settings: Settings) -> None:
    http.post("/auth/register", json=EMILE)
    token = next(iter(http.cookies.values()))
    dump = "\n".join(sqlite3.connect(settings.database).iterdump())
    assert "emile@example.com" in dump
    assert EMILE["password"] not in dump
    assert token not in dump


def _age_session(settings: Settings, left: timedelta) -> None:
    with sqlite3.connect(settings.database) as db:
        until = (now() + left).replace(tzinfo=None).isoformat(" ")
        db.execute("UPDATE login_sessions SET expires_at = ?", (until,))


def test_session_ends_after_a_year(http: TestClient, settings: Settings) -> None:
    http.post("/auth/register", json=EMILE)
    _age_session(settings, timedelta(seconds=-1))
    assert http.get("/auth/me").status_code == 401


def test_session_is_extended_for_who_keeps_playing(
    http: TestClient, settings: Settings
) -> None:
    http.post("/auth/register", json=EMILE)
    assert "set-cookie" not in http.get("/auth/me").headers
    _age_session(settings, timedelta(days=200))
    assert "max-age=31536000" in http.get("/auth/me").headers["set-cookie"].lower()
    _, until = (
        sqlite3.connect(settings.database)
        .execute("SELECT token_hash, expires_at FROM login_sessions")
        .fetchone()
    )
    assert until > (now() + timedelta(days=360)).isoformat(" ")

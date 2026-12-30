"""Wissen: wat van jou is verdwijnt helemaal, wat van een ander is blijft staan."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlmodel import Session, SQLModel

from app.main import create_app
from app.photos import PhotoStore
from app.settings import Settings
from tests.conftest import Join, Player, browser, photo_bytes

PASSWORD = "lekker-pintje"


def files(settings: Settings) -> set[str]:
    return {file.stem.removesuffix("-klein") for file in settings.photos.iterdir()}


def photo_id(item: dict) -> str:
    return item["photo_url"].rsplit("/", 1)[-1]


def set_photo(player: Player) -> dict:
    answer = player.http.post(
        "/auth/me/photo", files={"photo": ("p.jpg", photo_bytes(), "image/jpeg")}
    )
    assert answer.status_code == 200
    return answer.json()


def delete_account(player: Player, password: str = PASSWORD):
    return player.http.post("/auth/me/delete", json={"password": password})


def two_friends(join: Join) -> tuple[Player, Player, str]:
    emile, noor = join("Emile"), join("Noor")
    emile.befriend(noor)
    return emile, noor, emile.new_group("Vrijdag", noor)


def test_you_can_delete_your_split(join: Join, settings: Settings) -> None:
    emile, noor, group_id = two_friends(join)
    glass = emile.add_glass(group_id).json()
    best = emile.split(group_id, glass["id"], 0.6).json()
    other = emile.split(group_id, glass["id"], 0.5).json()
    path = f"/groups/{group_id}/splits/{best['id']}"
    assert emile.http.delete(path).status_code == 204
    assert emile.http.get(path).status_code == 404
    assert noor.photo(best["photo_url"]).status_code == 404
    assert files(settings) == {photo_id(glass), photo_id(other)}
    # Je volgende beste score telt nu.
    board = noor.http.get(f"/groups/{group_id}/leaderboard").json()
    assert board["brands"][0]["entries"][0]["split_id"] == other["id"]


def test_nobody_deletes_what_belongs_to_someone_else(join: Join) -> None:
    emile, noor, group_id = two_friends(join)
    glass_id = emile.add_glass(group_id).json()["id"]
    split_id = emile.split(group_id, glass_id, 0.5).json()["id"]
    stranger = join("Stan")
    elsewhere = noor.new_group("Anders")
    for path in (f"splits/{split_id}", f"glasses/{glass_id}"):
        assert noor.http.delete(f"/groups/{group_id}/{path}").status_code == 403
        assert stranger.http.delete(f"/groups/{group_id}/{path}").status_code == 404
        assert noor.http.delete(f"/groups/{elsewhere}/{path}").status_code == 404
    assert emile.http.get(f"/groups/{group_id}/splits/{split_id}").status_code == 200


def test_a_deleted_glass_leaves_the_scores_alone(join: Join, settings: Settings) -> None:
    emile, noor, group_id = two_friends(join)
    glass = emile.add_glass(group_id, "Stella").json()
    split = noor.split(group_id, glass["id"], 0.55).json()
    path = f"/groups/{group_id}/glasses/{glass['id']}"
    assert emile.http.delete(path).status_code == 204
    assert emile.http.get(f"/groups/{group_id}").json()["glasses"] == []
    kept = noor.http.get(f"/groups/{group_id}/splits/{split['id']}").json()
    assert (kept["brand"], kept["line"], kept["score"]) == ("Stella", 0.6, split["score"])
    assert files(settings) == {photo_id(split)}
    # Een merk waarop gespeeld is, blijft meetellen in het overzicht.
    summary = noor.http.get("/groups").json()[0]
    assert (summary["brands"], summary["my_brands_played"]) == (["Stella"], ["Stella"])
    assert noor.split(group_id, glass["id"], 0.5).status_code == 404


def test_a_new_glass_joins_the_scores_of_a_deleted_one(join: Join) -> None:
    emile, _, group_id = two_friends(join)
    glass_id = emile.add_glass(group_id, "Stella").json()["id"]
    emile.split(group_id, glass_id, 0.5)
    emile.http.delete(f"/groups/{group_id}/glasses/{glass_id}")
    assert emile.add_glass(group_id, "stella").json()["brand"] == "Stella"


def test_a_glass_deleted_during_an_upload_leaves_no_photo(
    join: Join, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    emile, noor, group_id = two_friends(join)
    glass_id = emile.add_glass(group_id).json()["id"]
    save = PhotoStore.save

    def slow_save(store: PhotoStore, *args) -> str:
        emile.http.delete(f"/groups/{group_id}/glasses/{glass_id}")
        return save(store, *args)

    monkeypatch.setattr(PhotoStore, "save", slow_save)
    answer = noor.split(group_id, glass_id, 0.5)
    assert answer.status_code == 409
    assert files(settings) == set()


def test_deleting_your_account_leaves_no_trace(
    app: FastAPI, join: Join, settings: Settings
) -> None:
    emile, noor, group_id = two_friends(join)
    glass = emile.add_glass(group_id, "Stella").json()
    mine = emile.split(group_id, glass["id"], 0.6).json()
    hers = noor.split(group_id, glass["id"], 0.5).json()
    left = emile.new_group("Verlaten", noor)
    emile.split(left, emile.add_glass(left).json()["id"], 0.5)
    assert emile.http.delete(f"/groups/{left}/members/me").status_code == 204
    alone = emile.new_group("Alleen")
    emile.add_glass(alone)
    set_photo(emile)
    phone = browser(app)
    login = {"email": emile.email, "password": PASSWORD}
    assert phone.post("/auth/login", json=login).status_code == 200

    answer = delete_account(emile)
    assert answer.status_code == 204
    assert answer.headers["clear-site-data"] == '"cache"'

    assert phone.get("/auth/me").status_code == 401
    assert phone.post("/auth/login", json=login).status_code == 401
    assert noor.http.get("/friends").json() == []
    group = noor.http.get(f"/groups/{group_id}").json()
    assert [member["name"] for member in group["members"]] == ["Noor"]
    shown = noor.http.get(f"/groups/{group_id}/splits").json()["splits"]
    assert [split["id"] for split in shown] == [hers["id"]]
    assert noor.photo(mine["photo_url"]).status_code == 404
    assert files(settings) == {photo_id(hers)}
    # Nergens in de database staat nog iets dat naar deze speler verwijst.
    with Session(app.state.engine) as db:
        for table in SQLModel.metadata.sorted_tables:
            for row in db.execute(select(table)):
                assert emile.id not in tuple(row), table.name
                assert emile.email not in tuple(row), table.name


def test_the_same_email_can_start_again(join: Join) -> None:
    assert delete_account(join("Emile")).status_code == 204
    assert join("Emile").http.get("/groups").json() == []


def test_deleting_your_account_needs_your_password(join: Join) -> None:
    emile = join("Emile")
    codes = [delete_account(emile, "raad").status_code for _ in range(11)]
    assert codes == [403] * 10 + [429]
    assert emile.http.get("/auth/me").status_code == 200


def test_only_who_is_logged_in_can_delete_an_account(http: TestClient) -> None:
    answer = http.post("/auth/me/delete", json={"password": PASSWORD})
    assert answer.status_code == 401


def test_a_group_disappears_with_its_last_member(join: Join, settings: Settings) -> None:
    emile, noor, group_id = two_friends(join)
    glass_id = emile.add_glass(group_id).json()["id"]
    noor.split(group_id, glass_id, 0.5)
    assert emile.http.delete(f"/groups/{group_id}/members/me").status_code == 204
    assert len(files(settings)) == 2
    assert noor.http.delete(f"/groups/{group_id}/members/me").status_code == 204
    assert files(settings) == set()


def test_deleting_makes_room_in_the_storage(settings: Settings) -> None:
    app = create_app(settings)
    emile = Player(app, "Emile")
    emile.add_glass(emile.new_group())
    assert app.state.photos.used > 0
    delete_account(emile)
    assert app.state.photos.used == 0

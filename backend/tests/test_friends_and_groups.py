from collections.abc import Callable

import pytest

from tests.conftest import Player

Join = Callable[[str], Player]


@pytest.fixture
def emile(join: Join) -> Player:
    return join("Emile")


@pytest.fixture
def noor(join: Join) -> Player:
    return join("Noor")


def names(answer) -> list[str]:
    assert answer.status_code == 200, answer.text
    return [person["name"] for person in answer.json()]


def test_friendship_goes_both_ways(emile: Player, noor: Player) -> None:
    typed = f" {noor.code[:4].lower()}-{noor.code[4:].lower()} "
    answer = emile.http.post("/friends", json={"code": typed})
    assert answer.json() == {
        "id": noor.id,
        "name": "Noor",
        "code": noor.code,
        "photo_url": None,
    }
    assert names(emile.http.get("/friends")) == ["Noor"]
    assert names(noor.http.get("/friends")) == ["Emile"]


def test_a_pasted_link_also_works(emile: Player, noor: Player) -> None:
    link = f"https://split.example.com/vriend/{noor.code}"
    assert emile.http.post("/friends", json={"code": link}).status_code == 200


def test_adding_twice_keeps_one_friend(emile: Player, noor: Player) -> None:
    emile.befriend(noor)
    emile.befriend(noor)
    noor.befriend(emile)
    assert names(emile.http.get("/friends")) == ["Noor"]


def test_unknown_code_and_own_code(emile: Player) -> None:
    unknown = emile.http.post("/friends", json={"code": "ZZZZ-ZZZZ"})
    assert (unknown.status_code, unknown.json()["detail"]) == (
        404,
        "Dit ID bestaat niet.",
    )
    own = emile.http.post("/friends", json={"code": emile.code})
    assert (own.status_code, own.json()["detail"]) == (400, "Dit is je eigen ID.")


def test_invite_page_finds_the_name(emile: Player, noor: Player) -> None:
    assert emile.http.get(f"/users/by-code/{noor.code}").json()["name"] == "Noor"
    assert emile.http.get("/users/by-code/ZZZZZZZZ").status_code == 404


def test_removing_a_friend_ends_it_for_both(emile: Player, noor: Player) -> None:
    emile.befriend(noor)
    assert emile.http.delete(f"/friends/{noor.id}").status_code == 204
    assert names(emile.http.get("/friends")) == []
    assert names(noor.http.get("/friends")) == []


def test_group_with_friends_includes_yourself(emile: Player, noor: Player) -> None:
    emile.befriend(noor)
    answer = emile.http.post(
        "/groups", json={"name": " Vrijdag ", "member_ids": [noor.id]}
    )
    group = answer.json()
    assert group["name"] == "Vrijdag"
    assert group["owner_id"] == emile.id
    assert group["glasses"] == []
    assert [member["name"] for member in group["members"]] == ["Emile", "Noor"]
    assert set(group["members"][0]) == {"id", "name", "code", "photo_url"}
    assert noor.http.get(f"/groups/{group['id']}").json() == group


def test_only_friends_can_be_added(emile: Player, noor: Player) -> None:
    for call in (
        lambda: emile.http.post("/groups", json={"name": "X", "member_ids": [noor.id]}),
        lambda: emile.http.post(
            f"/groups/{emile.new_group()}/members", json={"member_ids": [noor.id]}
        ),
    ):
        answer = call()
        assert answer.status_code == 400
        assert answer.json()["detail"] == "Je kunt alleen vrienden toevoegen."


def test_adding_a_friend_later_but_never_twice(emile: Player, noor: Player) -> None:
    emile.befriend(noor)
    group_id = emile.new_group()
    for _ in range(2):
        answer = emile.http.post(
            f"/groups/{group_id}/members", json={"member_ids": [noor.id, noor.id]}
        )
        assert [m["name"] for m in answer.json()["members"]] == ["Emile", "Noor"]


def test_a_stranger_sees_nothing_of_a_group(emile: Player, noor: Player) -> None:
    group_id = emile.new_group()
    for answer in (
        noor.http.get(f"/groups/{group_id}"),
        noor.http.get(f"/groups/{group_id}/splits"),
        noor.http.get(f"/groups/{group_id}/leaderboard"),
        noor.http.post(f"/groups/{group_id}/members", json={"member_ids": [noor.id]}),
        noor.http.delete(f"/groups/{group_id}/members/me"),
        noor.add_glass(group_id),
        noor.split(group_id, "x", 0.5),
    ):
        assert answer.status_code == 404
        assert answer.json()["detail"] == "Deze groep bestaat niet."
    assert noor.http.get("/groups").json() == []


def test_leaving_a_group(emile: Player, noor: Player) -> None:
    emile.befriend(noor)
    group_id = emile.new_group("Vrijdag", noor)
    assert noor.http.delete(f"/groups/{group_id}/members/me").status_code == 204
    assert noor.http.get(f"/groups/{group_id}").status_code == 404
    assert len(emile.http.get(f"/groups/{group_id}").json()["members"]) == 1

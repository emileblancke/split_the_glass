from datetime import UTC, datetime, timedelta

import pytest

from app.game import ScoredSplit, build_leaderboard, score_for
from tests.conftest import Join


# Dezelfde voorbeelden als frontend/src/game/score.test.ts.
@pytest.mark.parametrize(
    ("line", "level", "score"),
    [
        (0.6, 0.6, 100),
        (0.6, 0.57, 85),
        (0.6, 0.63, 85),
        (0.6, 0.5877, 93.9),
        (0.9, 0.1, 0),
    ],
)
def test_score(line: float, level: float, score: float) -> None:
    assert score_for(line=line, level=level) == score


def played(user: str, brand: str, score: float, day: int = 1) -> ScoredSplit:
    return ScoredSplit(
        id=f"{user}-{brand}-{score}",
        group_id="g",
        user_id=user,
        brand=brand,
        line=0,
        level=0,
        score=score,
        created_at=datetime(2026, 12, 1, tzinfo=UTC) + timedelta(days=day),
    )


def rows(entries) -> list[tuple]:
    return [(entry.user_id, entry.score, entry.rank) for entry in entries]


def test_only_the_best_score_per_brand_counts() -> None:
    board = build_leaderboard(
        [
            played("an", "Jupiler", 40),
            played("an", "Jupiler", 90),
            played("bo", "Jupiler", 70),
        ]
    )
    assert [brand.brand for brand in board.brands] == ["Jupiler"]
    assert rows(board.brands[0].entries) == [("an", 90, 1), ("bo", 70, 2)]


def test_total_adds_the_best_scores_per_brand() -> None:
    board = build_leaderboard(
        [
            played("an", "Jupiler", 90),
            played("bo", "Jupiler", 70),
            played("bo", "Stella", 60.5),
        ]
    )
    assert rows(board.total) == [("bo", 130.5, 1), ("an", 90, 2)]
    assert [entry.brands_played for entry in board.total] == [2, 1]


def test_equal_scores_share_a_place_and_the_first_one_stands_on_top() -> None:
    board = build_leaderboard(
        [
            played("an", "Stella", 80, day=5),
            played("bo", "Stella", 80, day=2),
            played("cas", "Stella", 50),
        ]
    )
    assert rows(board.brands[0].entries) == [("bo", 80, 1), ("an", 80, 1), ("cas", 50, 3)]


def test_decimals_add_up_exactly() -> None:
    board = build_leaderboard([played("an", "A", 0.1), played("an", "B", 0.2)])
    assert board.total[0].score == 0.3


def test_a_round_from_split_to_leaderboard(join: Join) -> None:
    emile, noor = join("Emile"), join("Noor")
    emile.befriend(noor)
    group_id = emile.new_group("Vrijdag", noor)
    glass = emile.add_glass(group_id, "Stella", 0.6).json()

    answer = emile.split(group_id, glass["id"], 0.57)
    assert answer.status_code == 201
    split = answer.json()
    assert split["score"] == 85
    assert split["brand"] == "Stella"
    assert split["line"] == 0.6
    assert split["adjusted"] is False
    assert split["user_id"] == emile.id
    noor.split(group_id, glass["id"], 0.59, adjusted=True)

    answer = emile.http.get(f"/groups/{group_id}/splits").json()
    newest_first = answer["splits"]
    assert answer["more"] is False
    assert [s["score"] for s in newest_first] == [95, 85]
    assert newest_first[0]["adjusted"] is True
    assert newest_first[1] == split
    detail = emile.http.get(f"/groups/{group_id}/splits/{split['id']}")
    assert detail.json() == split

    assert emile.http.get(f"/groups/{group_id}/leaderboard").json() == {
        "brands": [
            {
                "brand": "Stella",
                "entries": [
                    {
                        "user_id": noor.id,
                        "score": 95,
                        "rank": 1,
                        "split_id": newest_first[0]["id"],
                        "line": 0.6,
                        "level": 0.59,
                    },
                    {
                        "user_id": emile.id,
                        "score": 85,
                        "rank": 2,
                        "split_id": split["id"],
                        "line": 0.6,
                        "level": 0.57,
                    },
                ],
            }
        ],
        "total": [
            {"user_id": noor.id, "score": 95, "rank": 1, "brands_played": 1},
            {"user_id": emile.id, "score": 85, "rank": 2, "brands_played": 1},
        ],
    }


def test_splits_come_in_pages(join: Join, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.routes.play.SPLITS_SHOWN", 2)
    emile = join("Emile")
    group_id = emile.new_group()
    glass_id = emile.add_glass(group_id).json()["id"]
    made = [emile.split(group_id, glass_id, 0.5).json()["id"] for _ in range(5)]
    seen, before = [], ""
    while True:
        page = emile.http.get(f"/groups/{group_id}/splits{before}").json()
        seen += [split["id"] for split in page["splits"]]
        if not page["more"]:
            break
        before = f"?before={seen[-1]}"
    assert seen == made[::-1]


def test_one_split_only_inside_its_own_group(join: Join) -> None:
    emile = join("Emile")
    friday, saturday = emile.new_group("Vrijdag"), emile.new_group("Zaterdag")
    glass_id = emile.add_glass(friday).json()["id"]
    split_id = emile.split(friday, glass_id, 0.5).json()["id"]
    assert emile.http.get(f"/groups/{friday}/splits/{split_id}").status_code == 200
    for path in (f"{saturday}/splits/{split_id}", f"{friday}/splits/x"):
        answer = emile.http.get(f"/groups/{path}")
        assert answer.status_code == 404
        assert answer.json()["detail"] == "Deze split bestaat niet."


def test_overview_shows_where_you_stand(join: Join) -> None:
    emile = join("Emile")
    group_id = emile.new_group()
    stella = emile.add_glass(group_id, "Stella", 0.6).json()
    emile.add_glass(group_id, "Duvel", 0.5)
    [before] = emile.http.get("/groups").json()
    assert before["my_rank"] is None
    emile.split(group_id, stella["id"], 0.6)
    [summary] = emile.http.get("/groups").json()
    assert [member["id"] for member in summary.pop("members")] == [emile.id]
    assert summary == {
        "id": group_id,
        "name": "Vrijdag",
        "brands": ["Stella", "Duvel"],
        "my_brands_played": ["Stella"],
        "my_rank": 1,
    }


def test_a_glass_from_another_group_does_not_count(join: Join) -> None:
    emile = join("Emile")
    elsewhere = emile.add_glass(emile.new_group("Zaterdag")).json()
    answer = emile.split(emile.new_group("Vrijdag"), elsewhere["id"], 0.5)
    assert answer.status_code == 404
    assert answer.json()["detail"] == "Dit glas bestaat niet in deze groep."


def test_personal_ranking_over_all_groups(join: Join) -> None:
    emile, noor = join("Emile"), join("Noor")
    emile.befriend(noor)
    friday = emile.new_group("Vrijdag", noor)
    saturday = emile.new_group("Zaterdag")
    stella = emile.add_glass(friday, "Stella", 0.6).json()["id"]
    duvel = emile.add_glass(saturday, "Duvel", 0.5).json()["id"]
    emile.split(friday, stella, 0.5)
    emile.split(saturday, duvel, 0.49)
    emile.split(friday, stella, 0.58)
    noor.split(friday, stella, 0.6)

    best = emile.http.get("/splits/best").json()
    assert [(s["score"], s["brand"], s["group_name"]) for s in best] == [
        (95, "Duvel", "Zaterdag"),
        (90, "Stella", "Vrijdag"),
        (50, "Stella", "Vrijdag"),
    ]
    emile.http.delete(f"/groups/{saturday}/members/me")
    assert [s["brand"] for s in emile.http.get("/splits/best").json()] == [
        "Stella",
        "Stella",
    ]


def test_someone_who_left_stays_on_the_leaderboard(join: Join) -> None:
    emile, noor = join("Emile"), join("Noor")
    emile.befriend(noor)
    group_id = emile.new_group("Vrijdag", noor)
    glass = emile.add_glass(group_id).json()
    noor.split(group_id, glass["id"], 0.6)
    noor.http.delete(f"/groups/{group_id}/members/me")
    board = emile.http.get(f"/groups/{group_id}/leaderboard").json()
    assert board["total"][0]["user_id"] == noor.id

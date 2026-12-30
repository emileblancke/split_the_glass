"""De spelregels. Zelfde uitkomst als frontend/src/game, dat de demo gebruikt."""

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import NamedTuple

from app.schemas import BrandBoard, BrandEntry, Leaderboard, TotalEntry

POINTS_PER_PERCENT = 5


def score_for(*, line: float, level: float) -> float:
    percent_off = abs(line - level) * 100
    score = max(0.0, 100 - percent_off * POINTS_PER_PERCENT)
    # Halven gaan naar boven, zoals Math.round in de app.
    return math.floor(score * 10 + 0.5) / 10


class ScoredSplit(NamedTuple):
    """Alleen wat het klassement van een split nodig heeft."""

    id: str
    group_id: str
    user_id: str
    brand: str
    line: float
    level: float
    score: float
    created_at: datetime


@dataclass
class _Total:
    # In tienden, anders geeft 0,1 + 0,2 geen 0,3.
    tenths: int = 0
    brands_played: int = 0


def _ranks(scores: Sequence[float]) -> list[int]:
    """Gelijke scores delen een plaats, en de volgende plaats valt dan weg."""
    return [scores.index(score) + 1 for score in scores]


def build_leaderboard(splits: Iterable[ScoredSplit]) -> Leaderboard:
    best_by_brand: dict[str, dict[str, ScoredSplit]] = {}
    for split in sorted(splits, key=lambda s: s.created_at):
        best = best_by_brand.setdefault(split.brand, {})
        if split.user_id not in best or split.score > best[split.user_id].score:
            best[split.user_id] = split

    totals: dict[str, _Total] = {}
    brands: list[BrandBoard] = []
    for brand, best in best_by_brand.items():
        ordered = sorted(best.values(), key=lambda s: (-s.score, s.created_at))
        for split in ordered:
            total = totals.setdefault(split.user_id, _Total())
            total.tenths += round(split.score * 10)
            total.brands_played += 1
        ranks = _ranks([split.score for split in ordered])
        brands.append(
            BrandBoard(
                brand=brand,
                entries=[
                    BrandEntry(
                        user_id=split.user_id,
                        score=split.score,
                        rank=rank,
                        split_id=split.id,
                        line=split.line,
                        level=split.level,
                    )
                    for split, rank in zip(ordered, ranks, strict=True)
                ],
            )
        )

    standing = sorted(totals.items(), key=lambda item: -item[1].tenths)
    ranks = _ranks([total.tenths for _, total in standing])
    return Leaderboard(
        brands=brands,
        total=[
            TotalEntry(
                user_id=user_id,
                score=total.tenths / 10,
                rank=rank,
                brands_played=total.brands_played,
            )
            for (user_id, total), rank in zip(standing, ranks, strict=True)
        ],
    )

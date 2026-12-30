from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlmodel import col, select

from app.deps import Db, GroupDep, MeDep, Photos
from app.erase import erase_split
from app.game import build_leaderboard
from app.models import Glass, Group, Membership, Split, User, photo_urls
from app.routes.groups import scored_splits
from app.schemas import BestSplit, Leaderboard, SplitPage, SplitPublic

router = APIRouter(tags=["spelen"])

BEST_SHOWN = 50
SPLITS_SHOWN = 50


def show_split(split: Split) -> SplitPublic:
    return SplitPublic(**split.model_dump(), **photo_urls(split.photo_id))


def get_split(split_id: str, group: GroupDep, db: Db) -> Split:
    split = db.get(Split, split_id)
    if not split or split.group_id != group.id:
        raise HTTPException(404, "Deze split bestaat niet.")
    return split


SplitDep = Annotated[Split, Depends(get_split)]


@router.get("/groups/{group_id}/splits")
def splits(group: GroupDep, db: Db, before: str | None = None) -> SplitPage:
    # Een id begint met het tijdstip, dus de volgorde van id's is die van spelen.
    query = select(Split).where(col(Split.group_id) == group.id)
    if before:
        query = query.where(col(Split.id) < before)
    found = db.exec(query.order_by(col(Split.id).desc()).limit(SPLITS_SHOWN + 1)).all()
    return SplitPage(
        splits=[show_split(split) for split in found[:SPLITS_SHOWN]],
        more=len(found) > SPLITS_SHOWN,
    )


@router.get("/groups/{group_id}/splits/{split_id}")
def split_detail(split: SplitDep) -> SplitPublic:
    return show_split(split)


@router.delete("/groups/{group_id}/splits/{split_id}", status_code=204)
def remove_split(split: SplitDep, me: MeDep, db: Db, photos: Photos) -> None:
    if split.user_id != me.id:
        raise HTTPException(403, "Je kunt alleen je eigen splits wissen.")
    erase_split(db, photos, split.id)


@router.get("/groups/{group_id}/leaderboard")
def leaderboard(group: GroupDep, db: Db) -> Leaderboard:
    return build_leaderboard(scored_splits(db, [group.id]))


@router.get("/splits/best")
def best_splits(me: MeDep, db: Db) -> list[BestSplit]:
    """Je eigen beste splits, over alle groepen waar je nu in zit."""
    found = db.exec(
        select(Split, Group.name)
        .join(Group, col(Group.id) == col(Split.group_id))
        .join(Membership, col(Membership.group_id) == col(Group.id))
        .where(col(Split.user_id) == me.id, col(Membership.user_id) == me.id)
        .order_by(col(Split.score).desc(), col(Split.created_at))
        .limit(BEST_SHOWN)
    )
    return [
        BestSplit(**show_split(split).model_dump(), group_name=name)
        for split, name in found
    ]


@router.get("/photos/{photo_id}", response_class=FileResponse)
@router.get("/photos/{photo_id}/{size}", response_class=FileResponse)
def photo(
    photo_id: str, me: MeDep, db: Db, photos: Photos, size: Literal["small"] | None = None
) -> FileResponse:
    # Een profielfoto mag elke speler zien. Je krijgt het adres, dat niet te raden is,
    # alleen van je vrienden, je groepen en wie zijn ID met je deelt.
    checks = [select(User.id).where(col(User.photo_id) == photo_id)]
    for table in (Glass, Split):
        checks.append(
            select(table.id)
            .join(Membership, col(Membership.group_id) == col(table.group_id))
            .where(col(table.photo_id) == photo_id, col(Membership.user_id) == me.id)
        )
    for check in checks:
        if db.exec(check).first():
            return FileResponse(
                photos.small(photo_id) if size else photos.path(photo_id),
                media_type="image/webp",
                # Een foto verandert nooit. Alleen de gsm zelf mag hem bewaren.
                headers={"cache-control": "private, max-age=31536000, immutable"},
            )
    raise HTTPException(404, "Deze foto bestaat niet.")

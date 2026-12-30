from collections import defaultdict
from collections.abc import Iterable, Iterator

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy.dialects.sqlite import insert
from sqlmodel import Session, col, select

from app.deps import Db, GroupDep, MeDep, Photos
from app.erase import erase_glass, leave
from app.game import ScoredSplit, build_leaderboard
from app.models import (
    Friendship,
    Glass,
    Group,
    Membership,
    Split,
    User,
    photo_urls,
)
from app.schemas import (
    GlassPublic,
    GroupPublic,
    GroupSummary,
    NewGroup,
    NewMembers,
    UserPublic,
)

router = APIRouter(prefix="/groups", tags=["groepen"])


def show_glass(glass: Glass) -> GlassPublic:
    return GlassPublic(**glass.model_dump(), **photo_urls(glass.photo_id))


def get_glass(db: Session, group: Group, glass_id: str) -> Glass:
    glass = db.get(Glass, glass_id)
    if not glass or glass.group_id != group.id:
        raise HTTPException(404, "Dit glas bestaat niet in deze groep.")
    return glass


def _members(db: Session, group_ids: Iterable[str]) -> dict[str, list[UserPublic]]:
    found: dict[str, list[UserPublic]] = defaultdict(list)
    rows = db.exec(
        select(Membership.group_id, User)
        .join(User, col(User.id) == col(Membership.user_id))
        .where(col(Membership.group_id).in_(group_ids))
        .order_by(col(Membership.joined_at))
    )
    for group_id, user in rows:
        found[group_id].append(UserPublic.model_validate(user))
    return found


def _show(db: Session, group: Group) -> GroupPublic:
    glasses = db.exec(
        select(Glass)
        .where(col(Glass.group_id) == group.id)
        .order_by(col(Glass.created_at))
    )
    return GroupPublic(
        id=group.id,
        name=group.name,
        members=_members(db, [group.id])[group.id],
        glasses=[show_glass(glass) for glass in glasses],
    )


def scored_splits(db: Session, group_ids: list[str]) -> Iterator[ScoredSplit]:
    """Alleen de kolommen die tellen, want het klassement leest elke split ooit."""
    columns = [col(getattr(Split, name)) for name in ScoredSplit._fields]
    rows = db.exec(select(*columns).where(col(Split.group_id).in_(group_ids)))
    return (ScoredSplit(*row) for row in rows)


def _add_friends(db: Session, group: Group, me: User, wanted: list[str]) -> None:
    ids = list(dict.fromkeys(wanted))
    friends = db.exec(
        select(Friendship.friend_id).where(
            col(Friendship.user_id) == me.id, col(Friendship.friend_id).in_(ids)
        )
    ).all()
    if len(friends) != len(ids):
        raise HTTPException(400, "Je kunt alleen vrienden toevoegen.")
    if ids:
        rows = [{"group_id": group.id, "user_id": user_id} for user_id in ids]
        db.exec(insert(Membership).values(rows).on_conflict_do_nothing())


@router.get("")
def groups(me: MeDep, db: Db) -> list[GroupSummary]:
    mine = db.exec(
        select(Group)
        .join(Membership, col(Membership.group_id) == col(Group.id))
        .where(col(Membership.user_id) == me.id)
        .order_by(col(Group.created_at))
    ).all()
    ids = [group.id for group in mine]
    members = _members(db, ids)
    brands: dict[str, dict[str, None]] = defaultdict(dict)
    for glass in db.exec(
        select(Glass).where(col(Glass.group_id).in_(ids)).order_by(col(Glass.created_at))
    ):
        brands[glass.group_id][glass.brand] = None
    splits: dict[str, list[ScoredSplit]] = defaultdict(list)
    for split in scored_splits(db, ids):
        splits[split.group_id].append(split)
        # Ook een merk waarvan het glas gewist is, telt nog mee.
        brands[split.group_id][split.brand] = None

    def summary(group: Group) -> GroupSummary:
        played = {s.brand for s in splits[group.id] if s.user_id == me.id}
        total = build_leaderboard(splits[group.id]).total
        return GroupSummary(
            id=group.id,
            name=group.name,
            members=members[group.id],
            brands=list(brands[group.id]),
            my_brands_played=[brand for brand in brands[group.id] if brand in played],
            my_rank=next((e.rank for e in total if e.user_id == me.id), None),
        )

    return [summary(group) for group in mine]


@router.post("", status_code=201)
def create_group(body: NewGroup, request: Request, me: MeDep, db: Db) -> GroupPublic:
    if not request.app.state.new_groups.allow(me.id):
        raise HTTPException(
            429, "Je hebt vandaag al veel groepen gemaakt. Morgen kan het weer."
        )
    group = Group(name=body.name, owner_id=me.id)
    db.add(group)
    db.flush()
    db.add(Membership(group_id=group.id, user_id=me.id))
    db.flush()
    _add_friends(db, group, me, [i for i in body.member_ids if i != me.id])
    db.commit()
    return _show(db, group)


@router.get("/{group_id}")
def group_detail(group: GroupDep, db: Db) -> GroupPublic:
    return _show(db, group)


@router.post("/{group_id}/members")
def add_members(body: NewMembers, group: GroupDep, me: MeDep, db: Db) -> GroupPublic:
    _add_friends(db, group, me, body.member_ids)
    db.commit()
    return _show(db, group)


@router.delete("/{group_id}/members/me", status_code=204)
def leave_group(group: GroupDep, me: MeDep, db: Db, photos: Photos) -> None:
    leave(db, photos, group.id, me.id)


@router.delete("/{group_id}/glasses/{glass_id}", status_code=204)
def remove_glass(
    glass_id: str, group: GroupDep, me: MeDep, db: Db, photos: Photos
) -> None:
    glass = get_glass(db, group, glass_id)
    if glass.added_by != me.id:
        raise HTTPException(403, "Alleen wie een glas toevoegde, kan het wissen.")
    erase_glass(db, photos, glass.id)

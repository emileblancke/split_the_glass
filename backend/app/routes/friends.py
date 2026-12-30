import re

from fastapi import APIRouter, HTTPException
from sqlalchemy.dialects.sqlite import insert
from sqlmodel import Session, col, delete, or_, select

from app.deps import Db, MeDep
from app.models import Friendship, User
from app.schemas import FriendCode, UserPublic

router = APIRouter(tags=["vrienden"])


def _by_code(db: Session, typed: str) -> User:
    """Neemt een getypt ID, met of zonder streepje, of een geplakte vriendenlink."""
    code = re.sub(r"[^A-Z0-9]", "", typed.rsplit("/vriend/", 1)[-1].upper())
    user = db.exec(select(User).where(col(User.code) == code)).first()
    if not user:
        raise HTTPException(404, "Dit ID bestaat niet.")
    return user


@router.get("/users/by-code/{code}", response_model=UserPublic)
def find_by_code(code: str, _me: MeDep, db: Db) -> User:
    return _by_code(db, code)


@router.get("/friends", response_model=list[UserPublic])
def friends(me: MeDep, db: Db) -> list[User]:
    return list(
        db.exec(
            select(User)
            .join(Friendship, col(Friendship.friend_id) == col(User.id))
            .where(col(Friendship.user_id) == me.id)
            .order_by(col(Friendship.created_at))
        )
    )


@router.post("/friends", response_model=UserPublic)
def add_friend(body: FriendCode, me: MeDep, db: Db) -> User:
    friend = _by_code(db, body.code)
    if friend.id == me.id:
        raise HTTPException(400, "Dit is je eigen ID.")
    both = [
        {"user_id": me.id, "friend_id": friend.id},
        {"user_id": friend.id, "friend_id": me.id},
    ]
    # Bestaat ze al, of voegt je vriend jou net ook toe, dan verandert er niets.
    db.exec(insert(Friendship).values(both).on_conflict_do_nothing())
    db.commit()
    return friend


@router.delete("/friends/{friend_id}", status_code=204)
def remove_friend(friend_id: str, me: MeDep, db: Db) -> None:
    user_id, other_id = col(Friendship.user_id), col(Friendship.friend_id)
    db.exec(
        delete(Friendship).where(
            or_(
                (user_id == me.id) & (other_id == friend_id),
                (user_id == friend_id) & (other_id == me.id),
            )
        )
    )
    db.commit()

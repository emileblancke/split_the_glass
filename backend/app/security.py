import hashlib
import secrets
import time
from collections import defaultdict, deque
from threading import Lock, Semaphore

from pwdlib import PasswordHash

_hasher = PasswordHash.recommended()
# Elke berekening kost met opzet 64 MB geheugen, dus niet te veel tegelijk.
_hashing = Semaphore(4)
# Hiertegen controleren we als een account niet bestaat, zodat het even lang duurt.
_NOBODY = _hasher.hash(secrets.token_urlsafe())

# Zonder tekens die op elkaar lijken, zoals O en 0.
_CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def hash_password(password: str) -> str:
    with _hashing:
        return _hasher.hash(password)


def password_matches(password: str, password_hash: str | None) -> bool:
    with _hashing:
        return _hasher.verify(password, password_hash or _NOBODY)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_code() -> str:
    return "".join(secrets.choice(_CODE_LETTERS) for _ in range(8))


class Throttle:
    """Telt pogingen per sleutel binnen een tijdvenster. Leeft in het geheugen."""

    def __init__(self, limit: int, seconds: float) -> None:
        self.limit = limit
        self.seconds = seconds
        self._lock = Lock()
        self._attempts: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        """Telt deze poging mee, tenzij de limiet al bereikt is."""
        with self._lock:
            self._forget_old()
            if len(self._attempts.get(key, ())) >= self.limit:
                return False
            self._attempts[key].append(time.monotonic())
            return True

    def clear(self, key: str) -> None:
        with self._lock:
            self._attempts.pop(key, None)

    def _forget_old(self) -> None:
        oldest = time.monotonic() - self.seconds
        for key, attempts in list(self._attempts.items()):
            while attempts and attempts[0] < oldest:
                attempts.popleft()
            if not attempts:
                del self._attempts[key]

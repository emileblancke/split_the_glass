import hashlib
import secrets
import time
from collections import deque
from ipaddress import IPv4Address, ip_address, ip_network
from threading import Lock

from pwdlib import PasswordHash

_hasher = PasswordHash.recommended()
# Hiertegen controleren we als een account niet bestaat, zodat het even lang duurt.
_NOBODY = _hasher.hash(secrets.token_urlsafe())

# Zonder tekens die op elkaar lijken, zoals O en 0.
_CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def password_matches(password: str, password_hash: str | None) -> bool:
    return _hasher.verify(password, password_hash or _NOBODY)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_code() -> str:
    return "".join(secrets.choice(_CODE_LETTERS) for _ in range(8))


def visitor_key(address: str) -> str:
    """Eén aansluiting is één bezoeker, ook met een nieuw IPv6-adres per verzoek."""
    try:
        ip = ip_address(address)
    except ValueError:
        return address
    if isinstance(ip, IPv4Address):
        return str(ip)
    if ip.ipv4_mapped:
        return str(ip.ipv4_mapped)
    return str(ip_network((ip, 64), strict=False))


class Throttle:
    """Telt pogingen per sleutel binnen een tijdvenster. Leeft in het geheugen."""

    def __init__(self, limit: int, seconds: float) -> None:
        self.limit = limit
        self.seconds = seconds
        self._lock = Lock()
        # Wie het laatst iets probeerde, staat achteraan. Zo volstaat het om vooraan op
        # te ruimen, ook met honderdduizend bezoekers.
        self._attempts: dict[str, deque[float]] = {}

    def allow(self, key: str) -> bool:
        """Telt deze poging mee, tenzij de limiet al bereikt is."""
        now = time.monotonic()
        with self._lock:
            self._forget_before(now - self.seconds)
            attempts = self._attempts.get(key, deque())
            while attempts and attempts[0] < now - self.seconds:
                attempts.popleft()
            if len(attempts) >= self.limit:
                return False
            attempts.append(now)
            self._attempts.pop(key, None)
            self._attempts[key] = attempts
            return True

    def clear(self, key: str) -> None:
        with self._lock:
            self._attempts.pop(key, None)

    def _forget_before(self, oldest: float) -> None:
        while self._attempts:
            key, attempts = next(iter(self._attempts.items()))
            if attempts[-1] >= oldest:
                return
            del self._attempts[key]

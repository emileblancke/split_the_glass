from pathlib import Path
from sqlite3 import Connection

from sqlalchemy import Engine, event
from sqlmodel import create_engine


def open_database(path: Path) -> Engine:
    path.parent.mkdir(parents=True, exist_ok=True)
    # Zonder limiet, want FastAPI werkt met meer threads dan er standaard verbindingen
    # zijn. Op een drukke avond wachten die anders op elkaar tot alles vastloopt.
    # Zonder de waarden in foutmeldingen, want dan staan er adressen in het logboek.
    engine = create_engine(f"sqlite:///{path}", max_overflow=-1, hide_parameters=True)

    @event.listens_for(engine, "connect")
    def prepare(connection: Connection, _record: object) -> None:
        connection.execute("PRAGMA foreign_keys = ON")
        # Lezen kan zo gewoon doorgaan terwijl iemand anders schrijft.
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("PRAGMA busy_timeout = 5000")

    return engine

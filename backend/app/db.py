from pathlib import Path
from sqlite3 import Connection

from sqlalchemy import Engine, event
from sqlmodel import create_engine


def open_database(path: Path) -> Engine:
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path}")

    @event.listens_for(engine, "connect")
    def prepare(connection: Connection, _record: object) -> None:
        connection.execute("PRAGMA foreign_keys = ON")
        # Lezen kan zo gewoon doorgaan terwijl iemand anders schrijft.
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("PRAGMA busy_timeout = 5000")

    return engine

from typing import Literal

from alembic import context
from sqlmodel import AutoString, SQLModel

from app.db import open_database
from app.models import UtcDateTime
from app.settings import Settings


def plain_types(kind: str, item: object, _context: object) -> str | Literal[False]:
    """Een migratie gebruikt gewone types, zodat ze niet van de app afhangt."""
    if kind == "type" and isinstance(item, UtcDateTime):
        return "sa.DateTime()"
    if kind == "type" and isinstance(item, AutoString):
        return "sa.String()"
    return False


data_dir = context.config.attributes.get("data_dir")
settings = Settings(data_dir=data_dir) if data_dir else Settings()

engine = open_database(settings.database)
with engine.connect() as connection:
    # Een tabel overzetten lukt anders niet zodra er iemand naar verwijst.
    connection.exec_driver_sql("PRAGMA foreign_keys = OFF")
    connection.commit()
    context.configure(
        connection=connection,
        target_metadata=SQLModel.metadata,
        # SQLite kan een kolom alleen wijzigen door de tabel over te zetten.
        render_as_batch=True,
        compare_type=True,
        render_item=plain_types,
        transactional_ddl=True,
    )
    with context.begin_transaction():
        # Python begint anders pas bij de eerste rij, en dan blijft een migratie die
        # halverwege stopt half staan. Zo verandert er alles of niets.
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        context.run_migrations()
engine.dispose()

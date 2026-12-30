"""wissen

Een glas of een account kan weg, terwijl de splits en groepen van anderen blijven.

Revision: 0003
Revises: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("splits") as batch_op:
        batch_op.alter_column("glass_id", existing_type=sa.String(), nullable=True)
    with op.batch_alter_table("groups") as batch_op:
        batch_op.alter_column("owner_id", existing_type=sa.String(), nullable=True)


def downgrade() -> None:
    with op.batch_alter_table("groups") as batch_op:
        batch_op.alter_column("owner_id", existing_type=sa.String(), nullable=False)
    with op.batch_alter_table("splits") as batch_op:
        batch_op.alter_column("glass_id", existing_type=sa.String(), nullable=False)

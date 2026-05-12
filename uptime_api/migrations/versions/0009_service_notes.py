"""add notes column to services

Revision ID: 0009
Revises: 0008
Create Date: 2026-05-11
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade() -> None:
    if not _has_column("services", "notes"):
        op.add_column(
            "services",
            sa.Column("notes", sa.Text(), nullable=True),
        )


def downgrade() -> None:
    op.drop_column("services", "notes")

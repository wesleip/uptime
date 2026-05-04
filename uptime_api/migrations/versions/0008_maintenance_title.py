"""add title to maintenance_windows

Revision ID: 0008
Revises: 0007
Create Date: 2026-05-04
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade() -> None:
    if not _has_column("maintenance_windows", "title"):
        op.add_column(
            "maintenance_windows",
            sa.Column("title", sa.String(255), nullable=False, server_default="Scheduled Maintenance"),
        )


def downgrade() -> None:
    op.drop_column("maintenance_windows", "title")

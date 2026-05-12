"""add check_retention_days to settings

Revision ID: 0010
Revises: 0009
Create Date: 2026-05-11
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade() -> None:
    if not _has_column("settings", "check_retention_days"):
        op.add_column(
            "settings",
            sa.Column(
                "check_retention_days",
                sa.Integer(),
                nullable=False,
                server_default="90",
            ),
        )


def downgrade() -> None:
    op.drop_column("settings", "check_retention_days")

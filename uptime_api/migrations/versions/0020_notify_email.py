"""add notify_email to settings

Revision ID: 0020
Revises: 0019
Create Date: 2026-05-20
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade():
    if not _has_column("settings", "notify_email"):
        op.add_column(
            "settings",
            sa.Column("notify_email", sa.String(255), nullable=True),
        )


def downgrade():
    if _has_column("settings", "notify_email"):
        op.drop_column("settings", "notify_email")

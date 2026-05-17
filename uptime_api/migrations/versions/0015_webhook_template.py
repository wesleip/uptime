"""add webhook_template to settings

Revision ID: 0015
Revises: 0014
Create Date: 2026-05-17
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade():
    if not _has_column("settings", "webhook_template"):
        op.add_column(
            "settings",
            sa.Column("webhook_template", sa.Text(), nullable=True),
        )


def downgrade():
    if _has_column("settings", "webhook_template"):
        op.drop_column("settings", "webhook_template")

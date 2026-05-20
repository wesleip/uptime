"""add global_blackout to settings

Revision ID: 0019
Revises: 0018
Create Date: 2026-05-20
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0019"
down_revision = "0018"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade():
    if not _has_column("settings", "global_blackout"):
        op.add_column(
            "settings",
            sa.Column(
                "global_blackout",
                sa.Boolean(),
                nullable=False,
                server_default="false",
            ),
        )


def downgrade():
    if _has_column("settings", "global_blackout"):
        op.drop_column("settings", "global_blackout")

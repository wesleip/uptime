"""add is_active to users

Revision ID: 0021
Revises: 0020
Create Date: 2026-05-20
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade():
    if not _has_column("users", "is_active"):
        op.add_column(
            "users",
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        )


def downgrade():
    if _has_column("users", "is_active"):
        op.drop_column("users", "is_active")

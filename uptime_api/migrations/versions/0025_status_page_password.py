"""Add password_hash to status_pages

Revision ID: 0025
Revises: 0024
Create Date: 2026-05-20
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0025"
down_revision = "0024"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade() -> None:
    if not _has_column("status_pages", "password_hash"):
        op.add_column(
            "status_pages",
            sa.Column("password_hash", sa.String(255), nullable=True),
        )


def downgrade() -> None:
    if _has_column("status_pages", "password_hash"):
        op.drop_column("status_pages", "password_hash")

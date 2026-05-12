"""add logo_url and primary_color to status_pages

Revision ID: 0013
Revises: 0012
Create Date: 2026-05-12
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade() -> None:
    if not _has_column("status_pages", "logo_url"):
        op.add_column("status_pages", sa.Column("logo_url", sa.String(2048), nullable=True))
    if not _has_column("status_pages", "primary_color"):
        op.add_column("status_pages", sa.Column("primary_color", sa.String(20), nullable=True))


def downgrade() -> None:
    op.drop_column("status_pages", "primary_color")
    op.drop_column("status_pages", "logo_url")

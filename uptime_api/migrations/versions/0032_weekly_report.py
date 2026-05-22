"""Add weekly_report_enabled to settings

Revision ID: 0032
Revises: 0031
Create Date: 2026-05-22
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0032"
down_revision = "0031"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade():
    if not _has_column("settings", "weekly_report_enabled"):
        op.add_column(
            "settings",
            sa.Column("weekly_report_enabled", sa.Boolean(), nullable=False, server_default="false"),
        )


def downgrade():
    op.drop_column("settings", "weekly_report_enabled")

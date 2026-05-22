"""Add pagerduty_key and opsgenie_key to settings

Revision ID: 0031
Revises: 0030
Create Date: 2026-05-22
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0031"
down_revision = "0030"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade():
    if not _has_column("settings", "pagerduty_key"):
        op.add_column("settings", sa.Column("pagerduty_key", sa.String(512), nullable=True, server_default=""))
    if not _has_column("settings", "opsgenie_key"):
        op.add_column("settings", sa.Column("opsgenie_key", sa.String(512), nullable=True, server_default=""))


def downgrade():
    op.drop_column("settings", "pagerduty_key")
    op.drop_column("settings", "opsgenie_key")

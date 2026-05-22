"""Add teams_webhook_url to services and settings

Revision ID: 0028
Revises: 0027
Create Date: 2026-05-22
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0028"
down_revision = "0027"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade():
    if not _has_column("services", "teams_webhook_url"):
        op.add_column("services", sa.Column("teams_webhook_url", sa.String(2048), nullable=True))
    if not _has_column("settings", "teams_webhook_url"):
        op.add_column("settings", sa.Column("teams_webhook_url", sa.String(2048), nullable=True, server_default=""))


def downgrade():
    op.drop_column("services", "teams_webhook_url")
    op.drop_column("settings", "teams_webhook_url")

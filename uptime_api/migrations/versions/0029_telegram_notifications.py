"""Add telegram_bot_token and telegram_chat_id to settings

Revision ID: 0029
Revises: 0028
Create Date: 2026-05-22
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade():
    if not _has_column("settings", "telegram_bot_token"):
        op.add_column("settings", sa.Column("telegram_bot_token", sa.String(512), nullable=True, server_default=""))
    if not _has_column("settings", "telegram_chat_id"):
        op.add_column("settings", sa.Column("telegram_chat_id", sa.String(128), nullable=True, server_default=""))


def downgrade():
    op.drop_column("settings", "telegram_bot_token")
    op.drop_column("settings", "telegram_chat_id")

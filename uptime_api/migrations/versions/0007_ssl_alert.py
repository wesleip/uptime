"""add ssl_alert_threshold to services

Revision ID: 0007
Revises: 0006
Create Date: 2026-05-01
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade() -> None:
    if not _has_column("services", "ssl_alert_threshold"):
        op.add_column(
            "services",
            sa.Column("ssl_alert_threshold", sa.Integer(), nullable=False, server_default="30"),
        )


def downgrade() -> None:
    op.drop_column("services", "ssl_alert_threshold")

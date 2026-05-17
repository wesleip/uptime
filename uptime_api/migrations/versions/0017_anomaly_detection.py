"""add enable_anomaly_detection to settings

Revision ID: 0017
Revises: 0016
Create Date: 2026-05-17
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade():
    if not _has_column("settings", "enable_anomaly_detection"):
        op.add_column(
            "settings",
            sa.Column("enable_anomaly_detection", sa.Boolean(), nullable=False, server_default="false"),
        )


def downgrade():
    if _has_column("settings", "enable_anomaly_detection"):
        op.drop_column("settings", "enable_anomaly_detection")

"""Flap detection: min_recovery_checks on alert_rules, consecutive_up_count on services

Revision ID: 0034
Revises: 0033
Create Date: 2026-05-22
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0034"
down_revision = "0033"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade():
    if not _has_column("alert_rules", "min_recovery_checks"):
        op.add_column(
            "alert_rules",
            sa.Column(
                "min_recovery_checks",
                sa.Integer(),
                nullable=False,
                server_default="1",
            ),
        )

    if not _has_column("services", "consecutive_up_count"):
        op.add_column(
            "services",
            sa.Column(
                "consecutive_up_count",
                sa.Integer(),
                nullable=False,
                server_default="0",
            ),
        )


def downgrade():
    op.drop_column("alert_rules", "min_recovery_checks")
    op.drop_column("services", "consecutive_up_count")

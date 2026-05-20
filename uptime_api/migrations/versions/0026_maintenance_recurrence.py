"""Add recurrence_rule to maintenance_windows

Revision ID: 0026
Revises: 0025
Create Date: 2026-05-20
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0026"
down_revision = "0025"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade() -> None:
    if not _has_column("maintenance_windows", "recurrence_rule"):
        op.add_column(
            "maintenance_windows",
            sa.Column("recurrence_rule", sa.String(255), nullable=True),
        )


def downgrade() -> None:
    if _has_column("maintenance_windows", "recurrence_rule"):
        op.drop_column("maintenance_windows", "recurrence_rule")

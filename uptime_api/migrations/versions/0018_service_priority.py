"""add priority to services

Revision ID: 0018
Revises: 0017
Create Date: 2026-05-20
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade():
    if not _has_column("services", "priority"):
        op.add_column(
            "services",
            sa.Column(
                "priority",
                sa.String(20),
                nullable=False,
                server_default="medium",
            ),
        )


def downgrade():
    if _has_column("services", "priority"):
        op.drop_column("services", "priority")

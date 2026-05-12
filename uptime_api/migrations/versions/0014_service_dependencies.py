"""add depends_on to services

Revision ID: 0014
Revises: 0013
Create Date: 2026-05-12
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade():
    if not _has_column("services", "depends_on"):
        op.add_column(
            "services",
            sa.Column(
                "depends_on",
                sa.Integer(),
                sa.ForeignKey("services.id", ondelete="SET NULL"),
                nullable=True,
            ),
        )


def downgrade():
    if _has_column("services", "depends_on"):
        op.drop_column("services", "depends_on")

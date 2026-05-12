"""add service_groups table and group_id to services

Revision ID: 0012
Revises: 0011
Create Date: 2026-05-12
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def _has_table(table: str) -> bool:
    return inspect(op.get_bind()).has_table(table)


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade() -> None:
    if not _has_table("service_groups"):
        op.create_table(
            "service_groups",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("color", sa.String(20), nullable=False, server_default="#6366f1"),
            sa.PrimaryKeyConstraint("id"),
        )

    if not _has_column("services", "group_id"):
        op.add_column(
            "services",
            sa.Column(
                "group_id",
                sa.Integer(),
                sa.ForeignKey("service_groups.id", ondelete="SET NULL"),
                nullable=True,
            ),
        )


def downgrade() -> None:
    op.drop_column("services", "group_id")
    op.drop_table("service_groups")

"""Multi-location monitoring: check_locations table, location on checks, min_locations_down on services

Revision ID: 0033
Revises: 0032
Create Date: 2026-05-22
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0033"
down_revision = "0032"
branch_labels = None
depends_on = None


def _has_table(name: str) -> bool:
    bind = op.get_bind()
    return inspect(bind).has_table(name)


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade():
    if not _has_table("check_locations"):
        op.create_table(
            "check_locations",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("name", sa.String(100), nullable=False),
            sa.Column("region", sa.String(100), nullable=True),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
        )

    if not _has_column("checks", "location"):
        op.add_column(
            "checks",
            sa.Column("location", sa.String(100), nullable=True),
        )

    if not _has_column("services", "min_locations_down"):
        op.add_column(
            "services",
            sa.Column(
                "min_locations_down",
                sa.Integer(),
                nullable=False,
                server_default="1",
            ),
        )


def downgrade():
    op.drop_column("services", "min_locations_down")
    op.drop_column("checks", "location")
    op.drop_table("check_locations")

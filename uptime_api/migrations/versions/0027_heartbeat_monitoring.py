"""Add heartbeat_token and last_ping to services

Revision ID: 0027
Revises: 0026
Create Date: 2026-05-20
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0027"
down_revision = "0026"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade() -> None:
    if not _has_column("services", "heartbeat_token"):
        op.add_column(
            "services",
            sa.Column("heartbeat_token", sa.String(64), nullable=True),
        )
        op.create_unique_constraint(
            "uq_services_heartbeat_token", "services", ["heartbeat_token"]
        )
    if not _has_column("services", "last_ping"):
        op.add_column(
            "services",
            sa.Column("last_ping", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade() -> None:
    if _has_column("services", "last_ping"):
        op.drop_column("services", "last_ping")
    if _has_column("services", "heartbeat_token"):
        op.drop_constraint("uq_services_heartbeat_token", "services", type_="unique")
        op.drop_column("services", "heartbeat_token")

"""add dns check columns to services

Revision ID: 0006
Revises: 0005
Create Date: 2026-05-01
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    cols = [c["name"] for c in inspect(op.get_bind()).get_columns(table)]
    return column in cols


def upgrade() -> None:
    if not _has_column("services", "dns_record_type"):
        op.add_column("services", sa.Column("dns_record_type", sa.String(10), nullable=False, server_default="A"))
    if not _has_column("services", "dns_expected_ip"):
        op.add_column("services", sa.Column("dns_expected_ip", sa.String(255), nullable=True))


def downgrade() -> None:
    op.drop_column("services", "dns_expected_ip")
    op.drop_column("services", "dns_record_type")

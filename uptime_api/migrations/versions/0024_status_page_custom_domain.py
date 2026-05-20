"""Add custom_domain to status_pages

Revision ID: 0024
Revises: 0023
Create Date: 2026-05-20
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0024"
down_revision = "0023"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade() -> None:
    if not _has_column("status_pages", "custom_domain"):
        op.add_column(
            "status_pages",
            sa.Column("custom_domain", sa.String(253), nullable=True),
        )
        op.create_unique_constraint(
            "uq_status_pages_custom_domain", "status_pages", ["custom_domain"]
        )


def downgrade() -> None:
    if _has_column("status_pages", "custom_domain"):
        op.drop_constraint("uq_status_pages_custom_domain", "status_pages", type_="unique")
        op.drop_column("status_pages", "custom_domain")

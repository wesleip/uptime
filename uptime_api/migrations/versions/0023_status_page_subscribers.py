"""add status_page_subscribers table

Revision ID: 0023
Revises: 0022
Create Date: 2026-05-20
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0023"
down_revision = "0022"
branch_labels = None
depends_on = None


def _table_exists(name: str) -> bool:
    return name in inspect(op.get_bind()).get_table_names()


def upgrade():
    if not _table_exists("status_page_subscribers"):
        op.create_table(
            "status_page_subscribers",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("slug", sa.String(100), nullable=False),
            sa.Column("email", sa.String(320), nullable=False),
            sa.Column("confirm_token", sa.String(64), nullable=False, unique=True),
            sa.Column("unsubscribe_token", sa.String(64), nullable=False, unique=True),
            sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_spsubscribers_slug", "status_page_subscribers", ["slug"])
        op.create_index(
            "ix_spsubscribers_email_slug",
            "status_page_subscribers",
            ["email", "slug"],
        )


def downgrade():
    if _table_exists("status_page_subscribers"):
        op.drop_index("ix_spsubscribers_email_slug", table_name="status_page_subscribers")
        op.drop_index("ix_spsubscribers_slug", table_name="status_page_subscribers")
        op.drop_table("status_page_subscribers")

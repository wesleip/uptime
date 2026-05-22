"""Screenshot on failure: screenshot_on_failure in settings, last_screenshot_at in services

Revision ID: 0035
Revises: 0034
Create Date: 2026-05-22
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0035"
down_revision = "0034"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def upgrade():
    if not _has_column("settings", "screenshot_on_failure"):
        op.add_column(
            "settings",
            sa.Column(
                "screenshot_on_failure",
                sa.Boolean(),
                nullable=False,
                server_default="false",
            ),
        )

    if not _has_column("services", "last_screenshot_at"):
        op.add_column(
            "services",
            sa.Column("last_screenshot_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade():
    op.drop_column("settings", "screenshot_on_failure")
    op.drop_column("services", "last_screenshot_at")

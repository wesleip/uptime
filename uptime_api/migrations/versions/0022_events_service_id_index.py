"""add index on events.service_id

Revision ID: 0022
Revises: 0021
Create Date: 2026-05-20
"""

from alembic import op
from sqlalchemy import inspect

revision = "0022"
down_revision = "0021"
branch_labels = None
depends_on = None


def _has_index(table: str, index_name: str) -> bool:
    return any(
        ix["name"] == index_name
        for ix in inspect(op.get_bind()).get_indexes(table)
    )


def upgrade():
    if not _has_index("events", "ix_events_service_id"):
        op.create_index("ix_events_service_id", "events", ["service_id"])


def downgrade():
    if _has_index("events", "ix_events_service_id"):
        op.drop_index("ix_events_service_id", table_name="events")

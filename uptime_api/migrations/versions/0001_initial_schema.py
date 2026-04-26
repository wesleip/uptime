"""initial schema

Revision ID: 0001
Revises:
Create Date: 2026-04-26
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def _existing_tables():
    return inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    tables = _existing_tables()

    if "users" not in tables:
        op.create_table(
            "users",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("username", sa.String(255), nullable=False),
            sa.Column("email", sa.String(255), nullable=False),
            sa.Column("hashed_password", sa.String(255), nullable=False),
            sa.Column("area", sa.String(255), nullable=False),
            sa.Column("role", sa.String(50), nullable=False, server_default="user"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("email"),
        )

    if "settings" not in tables:
        op.create_table(
            "settings",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("check_interval", sa.Integer(), nullable=False, server_default="10"),
            sa.Column("timeout", sa.Integer(), nullable=False, server_default="5"),
            sa.Column("max_retries", sa.Integer(), nullable=False, server_default="3"),
            sa.Column("up_latency", sa.Integer(), nullable=False, server_default="200"),
            sa.Column("degraded_latency", sa.Integer(), nullable=False, server_default="800"),
            sa.Column("webhook_url", sa.String(2048), nullable=False, server_default=""),
            sa.Column("notify_down", sa.Boolean(), nullable=False, server_default="true"),
            sa.Column("notify_degraded", sa.Boolean(), nullable=False, server_default="true"),
            sa.Column("notify_recovery", sa.Boolean(), nullable=False, server_default="true"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.execute("INSERT INTO settings (id) VALUES (1)")

    if "services" not in tables:
        op.create_table(
            "services",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("url", sa.String(2048), nullable=False),
            sa.Column("status", sa.String(50), nullable=False, server_default="UP"),
            sa.Column("latency", sa.Float(), nullable=True),
            sa.Column("last_check", sa.DateTime(timezone=True), nullable=True),
            sa.Column("failure_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("paused", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("tags", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("method", sa.String(10), nullable=False, server_default="GET"),
            sa.Column("expected_status_codes", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("keyword", sa.Text(), nullable=True),
            sa.Column("request_headers", sa.JSON(), nullable=False, server_default="{}"),
            sa.Column("request_body", sa.Text(), nullable=True),
            sa.Column("check_interval", sa.Integer(), nullable=True),
            sa.Column("timeout", sa.Integer(), nullable=True),
            sa.Column("max_retries", sa.Integer(), nullable=True),
            sa.Column("up_latency", sa.Integer(), nullable=True),
            sa.Column("degraded_latency", sa.Integer(), nullable=True),
            sa.Column("ssl_expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("ssl_last_checked", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_by", sa.Integer(), nullable=True),
            sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )

    if "checks" not in tables:
        op.create_table(
            "checks",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("service_id", sa.Integer(), nullable=False),
            sa.Column("status", sa.String(50), nullable=False),
            sa.Column("latency", sa.Float(), nullable=True),
            sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["service_id"], ["services.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_checks_service_id_timestamp", "checks", ["service_id", "timestamp"])

    if "events" not in tables:
        op.create_table(
            "events",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("service_id", sa.Integer(), nullable=False),
            sa.Column("type", sa.String(50), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("metadata", sa.JSON(), nullable=True),
            sa.ForeignKeyConstraint(["service_id"], ["services.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )

    if "maintenance_windows" not in tables:
        op.create_table(
            "maintenance_windows",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("service_id", sa.Integer(), nullable=False),
            sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("reason", sa.Text(), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["service_id"], ["services.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )


def downgrade() -> None:
    op.drop_table("maintenance_windows")
    op.drop_table("events")
    op.drop_index("ix_checks_service_id_timestamp", table_name="checks")
    op.drop_table("checks")
    op.drop_table("services")
    op.drop_table("settings")
    op.drop_table("users")

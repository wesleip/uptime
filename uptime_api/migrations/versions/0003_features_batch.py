"""add monitor types, incidents, status pages, notifications

Revision ID: 0003
Revises: 0002
Create Date: 2026-04-26
"""

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    return column in [c["name"] for c in inspect(op.get_bind()).get_columns(table)]


def _has_table(name: str) -> bool:
    return name in inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    # ── services: monitor type ──────────────────────────────
    if not _has_column("services", "monitor_type"):
        op.add_column("services", sa.Column("monitor_type", sa.String(20),
                      nullable=False, server_default="HTTP"))
    if not _has_column("services", "tcp_port"):
        op.add_column("services", sa.Column("tcp_port", sa.Integer(), nullable=True))

    # ── services: domain expiry ─────────────────────────────
    if not _has_column("services", "domain_expires_at"):
        op.add_column("services", sa.Column("domain_expires_at",
                      sa.DateTime(timezone=True), nullable=True))
    if not _has_column("services", "domain_last_checked"):
        op.add_column("services", sa.Column("domain_last_checked",
                      sa.DateTime(timezone=True), nullable=True))

    # ── services: per-service notifications ────────────────
    if not _has_column("services", "slack_webhook_url"):
        op.add_column("services", sa.Column("slack_webhook_url",
                      sa.String(2048), nullable=True))
    if not _has_column("services", "discord_webhook_url"):
        op.add_column("services", sa.Column("discord_webhook_url",
                      sa.String(2048), nullable=True))

    # ── settings: global Slack / Discord ───────────────────
    if not _has_column("settings", "slack_webhook_url"):
        op.add_column("settings", sa.Column("slack_webhook_url",
                      sa.String(2048), nullable=False, server_default=""))
    if not _has_column("settings", "discord_webhook_url"):
        op.add_column("settings", sa.Column("discord_webhook_url",
                      sa.String(2048), nullable=False, server_default=""))

    # ── incidents ──────────────────────────────────────────
    if not _has_table("incidents"):
        op.create_table(
            "incidents",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("service_id", sa.Integer(), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("status", sa.String(50), nullable=False, server_default="INVESTIGATING"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("updates", sa.JSON(), nullable=False, server_default="[]"),
            sa.ForeignKeyConstraint(["service_id"], ["services.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )

    # ── status pages ───────────────────────────────────────
    if not _has_table("status_pages"):
        op.create_table(
            "status_pages",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("slug", sa.String(100), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=False, server_default=""),
            sa.Column("service_ids", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("created_by", sa.Integer(), nullable=True),
            sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("slug"),
        )


def downgrade() -> None:
    op.drop_table("status_pages")
    op.drop_table("incidents")
    for col in ["discord_webhook_url", "slack_webhook_url"]:
        op.drop_column("settings", col)
    for col in ["discord_webhook_url", "slack_webhook_url",
                "domain_last_checked", "domain_expires_at",
                "tcp_port", "monitor_type"]:
        op.drop_column("services", col)

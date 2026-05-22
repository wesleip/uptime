"""Add escalation_policies table and escalation fields to alerts

Revision ID: 0030
Revises: 0029
Create Date: 2026-05-22
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0030"
down_revision = "0029"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in [c["name"] for c in inspect(bind).get_columns(table)]


def _has_table(name: str) -> bool:
    bind = op.get_bind()
    return inspect(bind).has_table(name)


def upgrade():
    if not _has_table("escalation_policies"):
        op.create_table(
            "escalation_policies",
            sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("service_id", sa.Integer, sa.ForeignKey("services.id", ondelete="CASCADE"), nullable=True),
            sa.Column("enabled", sa.Boolean, nullable=False, server_default="true"),
            sa.Column("steps", sa.JSON, nullable=False, server_default="[]"),
        )

    if not _has_column("alerts", "escalation_policy_id"):
        op.add_column("alerts", sa.Column(
            "escalation_policy_id", sa.Integer,
            sa.ForeignKey("escalation_policies.id", ondelete="SET NULL"),
            nullable=True,
        ))
    if not _has_column("alerts", "escalation_step"):
        op.add_column("alerts", sa.Column("escalation_step", sa.Integer, nullable=False, server_default="0"))
    if not _has_column("alerts", "next_escalation_at"):
        op.add_column("alerts", sa.Column("next_escalation_at", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    op.drop_column("alerts", "next_escalation_at")
    op.drop_column("alerts", "escalation_step")
    op.drop_column("alerts", "escalation_policy_id")
    op.drop_table("escalation_policies")

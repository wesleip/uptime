from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)

from sqlalchemy.orm import Mapped, mapped_column

from uptime_api.database.engine import Base



class UserORM(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255), unique=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    area: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(50), default="user")
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class ServiceGroupORM(Base):
    __tablename__ = "service_groups"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    color: Mapped[str] = mapped_column(String(20), default="#6366f1")


class ServiceORM(Base):
    __tablename__ = "services"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255))
    url: Mapped[str] = mapped_column(String(2048))
    status: Mapped[str] = mapped_column(String(50), default="UP")
    latency: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    last_check: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    failure_count: Mapped[int] = mapped_column(Integer, default=0)
    paused: Mapped[bool] = mapped_column(Boolean, default=False)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    method: Mapped[str] = mapped_column(String(10), default="GET")
    expected_status_codes: Mapped[list] = mapped_column(JSON, default=list)
    keyword: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    request_headers: Mapped[dict] = mapped_column(JSON, default=dict)
    request_body: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    check_interval: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    timeout: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    max_retries: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    up_latency: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    degraded_latency: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    ssl_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ssl_last_checked: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_by: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    # monitor type
    monitor_type: Mapped[str] = mapped_column(String(20), default="HTTP")
    tcp_port: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    # domain expiry
    domain_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    domain_last_checked: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # per-service notification overrides
    slack_webhook_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    discord_webhook_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    teams_webhook_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    # DNS check
    dns_record_type: Mapped[str] = mapped_column(String(10), default="A")
    dns_expected_ip: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    # SSL alert threshold
    ssl_alert_threshold: Mapped[int] = mapped_column(Integer, default=30)
    # Free-form notes/context for operators
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # SLA target percentage (e.g. 99.9)
    sla_target: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    # Priority level: critical | high | medium | low
    priority: Mapped[str] = mapped_column(String(20), default="medium")
    # Heartbeat monitoring
    heartbeat_token: Mapped[Optional[str]] = mapped_column(String(64), unique=True, nullable=True)
    last_ping: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    # Group/folder
    group_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("service_groups.id", ondelete="SET NULL"),
        nullable=True,
    )
    # Dependency (parent service)
    depends_on: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("services.id", ondelete="SET NULL"),
        nullable=True,
    )
    # Multi-location: how many locations must report DOWN before triggering DOWN
    min_locations_down: Mapped[int] = mapped_column(Integer, default=1)
    # Flap detection: tracks consecutive UP checks for deferred recovery notification
    consecutive_up_count: Mapped[int] = mapped_column(Integer, default=0)
    # Screenshot on failure
    last_screenshot_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class CheckLocationORM(Base):
    __tablename__ = "check_locations"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100))
    region: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    last_seen_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class CheckORM(Base):
    __tablename__ = "checks"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    service_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("services.id", ondelete="CASCADE")
    )
    status: Mapped[str] = mapped_column(String(50))
    latency: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    location: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    __table_args__ = (
        Index("ix_checks_service_id_timestamp", "service_id", "timestamp"),
    )


class EventORM(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    service_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("services.id", ondelete="CASCADE")
    )
    type: Mapped[str] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    event_metadata: Mapped[Optional[dict]] = mapped_column(
        "metadata", JSON, nullable=True
    )

    __table_args__ = (
        Index("ix_events_service_id", "service_id"),
    )


class MaintenanceWindowORM(Base):
    __tablename__ = "maintenance_windows"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    service_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("services.id", ondelete="CASCADE")
    )
    title: Mapped[str] = mapped_column(String(255), default="Scheduled Maintenance")
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    reason: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    recurrence_rule: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)


class ApiKeyORM(Base):
    __tablename__ = "api_keys"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(255))
    key_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class SettingsORM(Base):
    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    check_interval: Mapped[int] = mapped_column(Integer, default=10)
    timeout: Mapped[int] = mapped_column(Integer, default=5)
    max_retries: Mapped[int] = mapped_column(Integer, default=3)
    up_latency: Mapped[int] = mapped_column(Integer, default=200)
    degraded_latency: Mapped[int] = mapped_column(Integer, default=800)
    webhook_url: Mapped[str] = mapped_column(String(2048), default="")
    notify_down: Mapped[bool] = mapped_column(Boolean, default=True)
    notify_degraded: Mapped[bool] = mapped_column(Boolean, default=True)
    notify_recovery: Mapped[bool] = mapped_column(Boolean, default=True)
    slack_webhook_url: Mapped[str] = mapped_column(String(2048), default="")
    discord_webhook_url: Mapped[str] = mapped_column(String(2048), default="")
    teams_webhook_url: Mapped[str] = mapped_column(String(2048), default="")
    check_retention_days: Mapped[int] = mapped_column(Integer, default=90)
    webhook_template: Mapped[Optional[str]] = mapped_column(Text(), nullable=True)
    enable_anomaly_detection: Mapped[bool] = mapped_column(Boolean, default=False)
    global_blackout: Mapped[bool] = mapped_column(Boolean, default=False)
    notify_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    telegram_bot_token: Mapped[str] = mapped_column(String(512), default="")
    telegram_chat_id: Mapped[str] = mapped_column(String(128), default="")
    pagerduty_key: Mapped[str] = mapped_column(String(512), default="")
    opsgenie_key: Mapped[str] = mapped_column(String(512), default="")
    weekly_report_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    screenshot_on_failure: Mapped[bool] = mapped_column(Boolean, default=False)


class IncidentORM(Base):
    __tablename__ = "incidents"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    service_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("services.id", ondelete="CASCADE")
    )
    title: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(50), default="INVESTIGATING")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    updates: Mapped[list] = mapped_column(JSON, default=list)


class StatusPageORM(Base):
    __tablename__ = "status_pages"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, default="")
    service_ids: Mapped[list] = mapped_column(JSON, default=list)
    created_by: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    logo_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    primary_color: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    custom_domain: Mapped[Optional[str]] = mapped_column(String(253), unique=True, nullable=True)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)


class AlertRuleORM(Base):
    __tablename__ = "alert_rules"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    service_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("services.id", ondelete="CASCADE"), nullable=True
    )
    min_consecutive_failures: Mapped[int] = mapped_column(Integer, default=1)
    min_recovery_checks: Mapped[int] = mapped_column(Integer, default=1)
    notify_down: Mapped[bool] = mapped_column(Boolean, default=True)
    notify_degraded: Mapped[bool] = mapped_column(Boolean, default=False)
    notify_recovery: Mapped[bool] = mapped_column(Boolean, default=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)


class AlertSilenceORM(Base):
    __tablename__ = "alert_silences"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    service_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("services.id", ondelete="CASCADE"), nullable=True
    )
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AlertORM(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    service_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("services.id", ondelete="CASCADE")
    )
    type: Mapped[str] = mapped_column(String(50))
    status: Mapped[str] = mapped_column(String(50), default="ACTIVE")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    acknowledged_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    acknowledged_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    escalation_policy_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("escalation_policies.id", ondelete="SET NULL"), nullable=True
    )
    escalation_step: Mapped[int] = mapped_column(Integer, default=0)
    next_escalation_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class EscalationPolicyORM(Base):
    __tablename__ = "escalation_policies"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255))
    service_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("services.id", ondelete="CASCADE"), nullable=True
    )
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    # steps: list of {step_order, delay_minutes, channel, target}
    steps: Mapped[list] = mapped_column(JSON, default=list)


class AuditLogORM(Base):
    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    username: Mapped[str] = mapped_column(String(255))
    action: Mapped[str] = mapped_column(String(50))
    entity_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    entity_name: Mapped[str] = mapped_column(String(255))
    changes: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        Index("ix_audit_log_created_at", "created_at"),
    )


class StatusPageSubscriberORM(Base):
    __tablename__ = "status_page_subscribers"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(320))
    # token used to confirm the subscription
    confirm_token: Mapped[str] = mapped_column(String(64), unique=True)
    # token used in the unsubscribe link (separate so confirmed subs stay safe)
    unsubscribe_token: Mapped[str] = mapped_column(String(64), unique=True)
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        Index("ix_spsubscribers_slug", "slug"),
        Index("ix_spsubscribers_email_slug", "email", "slug"),
    )

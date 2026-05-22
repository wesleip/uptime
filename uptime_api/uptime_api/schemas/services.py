from datetime import datetime
from typing import Optional, List, Literal
from pydantic import BaseModel, field_validator, model_validator

from uptime_api.utils.ssrf import validate_webhook_url

MonitorType = Literal["HTTP", "TCP", "ICMP", "WEBSOCKET", "DNS", "HEARTBEAT"]
PriorityLevel = Literal["critical", "high", "medium", "low"]


class ServiceSchema(BaseModel):
    name: str
    url: str = ""
    tags: List[str] = []
    group_id: Optional[int] = None
    depends_on: Optional[int] = None
    monitor_type: MonitorType = "HTTP"
    tcp_port: Optional[int] = None
    dns_record_type: str = "A"
    dns_expected_ip: Optional[str] = None
    ssl_alert_threshold: int = 30
    slack_webhook_url: Optional[str] = None
    discord_webhook_url: Optional[str] = None
    teams_webhook_url: Optional[str] = None
    notes: Optional[str] = None
    sla_target: Optional[float] = None
    priority: PriorityLevel = "medium"
    min_locations_down: int = 1

    @field_validator("slack_webhook_url", "discord_webhook_url", "teams_webhook_url", mode="before")
    @classmethod
    def _validate_webhook_urls(cls, v):
        return validate_webhook_url(v)


class ServicePublicSchema(BaseModel):
    id: int
    name: str
    url: str
    status: str
    latency: Optional[float] = None
    lastCheck: Optional[datetime] = None
    paused: bool = False
    tags: List[str] = []
    group_id: Optional[int] = None
    group_name: Optional[str] = None
    group_color: Optional[str] = None
    method: str = "GET"
    monitor_type: str = "HTTP"
    tcp_port: Optional[int] = None
    ssl_expires_at: Optional[datetime] = None
    domain_expires_at: Optional[datetime] = None
    created_by: Optional[int] = None
    creator_username: Optional[str] = None
    creator_area: Optional[str] = None
    dns_record_type: str = "A"
    dns_expected_ip: Optional[str] = None
    ssl_alert_threshold: int = 30
    slack_webhook_url: Optional[str] = None
    discord_webhook_url: Optional[str] = None
    teams_webhook_url: Optional[str] = None
    notes: Optional[str] = None
    sla_target: Optional[float] = None
    sla_met: Optional[bool] = None
    depends_on: Optional[int] = None
    depends_on_name: Optional[str] = None
    is_affected: bool = False
    priority: str = "medium"
    heartbeat_token: Optional[str] = None
    last_ping: Optional[datetime] = None
    min_locations_down: int = 1


class ServiceListPublicSchema(BaseModel):
    services: List[ServicePublicSchema]


class ServiceConfigSchema(BaseModel):
    check_interval: Optional[int] = None
    timeout: Optional[int] = None
    max_retries: Optional[int] = None
    up_latency: Optional[int] = None
    degraded_latency: Optional[int] = None
    method: str = "GET"
    expected_status_codes: List[int] = []
    keyword: Optional[str] = None
    request_headers: dict = {}
    request_body: Optional[str] = None

    @model_validator(mode="after")
    def validate_latency_order(self):
        up = self.up_latency
        deg = self.degraded_latency
        if up is not None and deg is not None and deg <= up:
            raise ValueError("degraded_latency must be greater than up_latency")
        return self


class BatchIdsSchema(BaseModel):
    ids: List[int]

    @model_validator(mode="after")
    def validate_ids(self):
        if not self.ids:
            raise ValueError("ids list must not be empty")
        if len(self.ids) > 100:
            raise ValueError("Maximum 100 ids per batch operation")
        return self


class BulkConfigSchema(BaseModel):
    ids: List[int]
    check_interval: Optional[int] = None
    timeout: Optional[int] = None
    max_retries: Optional[int] = None
    up_latency: Optional[int] = None
    degraded_latency: Optional[int] = None

    @model_validator(mode="after")
    def validate_ids(self):
        if not self.ids:
            raise ValueError("ids list must not be empty")
        if len(self.ids) > 100:
            raise ValueError("Maximum 100 ids per batch operation")
        return self


class MaintenanceWindowCreate(BaseModel):
    title: str = "Scheduled Maintenance"
    start_at: datetime
    end_at: datetime
    reason: str = ""
    recurrence_rule: Optional[str] = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_at <= self.start_at:
            raise ValueError("end_at must be after start_at")
        return self


class MaintenanceWindowPublic(BaseModel):
    id: int
    service_id: int
    title: str
    start_at: datetime
    end_at: datetime
    reason: str
    created_at: datetime
    active: bool
    recurrence_rule: Optional[str] = None


class IncidentUpdateCreate(BaseModel):
    message: str
    status: Literal["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED"]


class IncidentCreate(BaseModel):
    title: str
    status: Literal["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED"] = "INVESTIGATING"
    message: str = ""


class IncidentPublic(BaseModel):
    id: int
    service_id: int
    title: str
    status: str
    created_at: datetime
    resolved_at: Optional[datetime] = None
    updates: List[dict] = []


class StatusPageCreate(BaseModel):
    slug: str
    title: str
    description: str = ""
    service_ids: List[int] = []
    logo_url: Optional[str] = None
    primary_color: Optional[str] = None
    custom_domain: Optional[str] = None
    password: Optional[str] = None


class StatusPagePublic(BaseModel):
    id: int
    slug: str
    title: str
    description: str
    service_ids: List[int]
    logo_url: Optional[str] = None
    primary_color: Optional[str] = None
    custom_domain: Optional[str] = None
    is_protected: bool = False

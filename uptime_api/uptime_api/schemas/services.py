from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, model_validator


class ServiceSchema(BaseModel):
    name: str
    url: str
    tags: List[str] = []


class ServicePublicSchema(BaseModel):
    id: int
    name: str
    url: str
    status: str
    latency: Optional[float] = None
    lastCheck: Optional[datetime] = None
    paused: bool = False
    tags: List[str] = []
    method: str = "GET"
    ssl_expires_at: Optional[datetime] = None
    created_by: Optional[int] = None
    creator_username: Optional[str] = None


class ServiceListPublicSchema(BaseModel):
    services: List[ServicePublicSchema]


class ServiceConfigSchema(BaseModel):
    # timing overrides (None = use global)
    check_interval: Optional[int] = None
    timeout: Optional[int] = None
    max_retries: Optional[int] = None
    up_latency: Optional[int] = None
    degraded_latency: Optional[int] = None
    # advanced check options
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


class MaintenanceWindowCreate(BaseModel):
    start_at: datetime
    end_at: datetime
    reason: str = ""

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_at <= self.start_at:
            raise ValueError("end_at must be after start_at")
        return self


class MaintenanceWindowPublic(BaseModel):
    id: int
    service_id: int
    start_at: datetime
    end_at: datetime
    reason: str
    created_at: datetime
    active: bool

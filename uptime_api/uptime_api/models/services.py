from datetime import datetime
from enum import Enum
from typing import Optional


class ServiceStatus(str, Enum):
    UP = "UP"
    DOWN = "DOWN"
    DEGRADED = "DEGRADED"
    PAUSED = "PAUSED"


class Service:
    def __init__(self, id: int, name: str, url: str):
        self.id = id
        self.name = name
        self.url = url

        self.status: str = "UP"
        self.latency: Optional[float] = None
        self.last_check: Optional[datetime] = None

        self.failure_count: int = 0

        self.paused: bool = False

        # per-service check overrides — None means inherit from global settings
        self.check_interval: Optional[int] = None
        self.timeout: Optional[int] = None
        self.max_retries: Optional[int] = None
        self.up_latency: Optional[int] = None
        self.degraded_latency: Optional[int] = None

        # advanced HTTP check options
        self.method: str = "GET"
        self.expected_status_codes: list = []   # empty = any 2xx
        self.keyword: Optional[str] = None      # must appear in response body
        self.request_headers: dict = {}
        self.request_body: Optional[str] = None

        # organisation
        self.tags: list = []
        self.created_by: Optional[int] = None

        # SSL
        self.ssl_expires_at: Optional[datetime] = None
        self.ssl_last_checked: Optional[datetime] = None

from datetime import datetime
from typing import Literal


class CheckRecord:
    def __init__(
        self,
        service_id: int,
        status: Literal["UP", "DOWN", "DEGRADED"],
        latency: float | None,
        timestamp: datetime,
    ):
        self.service_id = service_id
        self.status = status
        self.latency = latency
        self.timestamp = timestamp

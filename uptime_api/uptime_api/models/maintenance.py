from dataclasses import dataclass
from datetime import datetime


@dataclass
class MaintenanceWindow:
    id: int
    service_id: int
    start_at: datetime
    end_at: datetime
    reason: str
    created_at: datetime

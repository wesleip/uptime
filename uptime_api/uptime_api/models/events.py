# models/event.py
from pydantic import BaseModel
from datetime import datetime
from typing import Optional

class Event(BaseModel):
    id: int
    service_id: int
    type: str
    created_at: datetime
    metadata: Optional[dict] = None
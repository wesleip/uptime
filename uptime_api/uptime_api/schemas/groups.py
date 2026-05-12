from typing import Optional
from pydantic import BaseModel


class ServiceGroupCreate(BaseModel):
    name: str
    description: Optional[str] = None
    color: str = "#6366f1"


class ServiceGroupPublic(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    color: str

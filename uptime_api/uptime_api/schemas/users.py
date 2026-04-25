from typing import Optional, List
from pydantic import BaseModel, EmailStr

class UserSchema(BaseModel):
    username: str
    email: EmailStr
    password: str
    area: str

class UserPublicSchema(BaseModel):
    id: int
    username: str
    email: EmailStr
    area: str

class UserUpdateSchema(BaseModel):
    username: Optional[str] = None
    email: Optional[EmailStr] = None
    area: Optional[str] = None

class UserListPublicSchema(BaseModel):
    users: List[UserPublicSchema]
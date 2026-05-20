from typing import Optional, List, Literal
from pydantic import BaseModel, EmailStr


class UserSchema(BaseModel):
    username: str
    email: EmailStr
    password: Optional[str] = None
    area: str
    role: Literal["admin", "user"] = "user"


class UserPublicSchema(BaseModel):
    id: int
    username: str
    email: EmailStr
    area: str
    role: Literal["admin", "user"] = "user"
    must_change_password: bool = False
    is_active: bool = True


class UserUpdateSchema(BaseModel):
    username: Optional[str] = None
    email: Optional[EmailStr] = None
    area: Optional[str] = None


class UserListPublicSchema(BaseModel):
    users: List[UserPublicSchema]


class ChangePasswordSchema(BaseModel):
    current_password: str
    new_password: str


class AdminSetPasswordSchema(BaseModel):
    new_password: str

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr
from uptime_api.db import db

router = APIRouter()


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


@router.post("/login")
async def login(data: LoginRequest):
    for user in db.users:
        if user.email == data.email:
            return {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "area": user.area,
            }
    raise HTTPException(status_code=401, detail="Invalid credentials")

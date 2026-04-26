import asyncio
import os
from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware

from uptime_api.routers import users
from uptime_api.routers import services
from uptime_api.routers import analytics
from uptime_api.routers import settings
from uptime_api.routers import auth

from uptime_api.services.monitor import monitor_loop

app = FastAPI()

_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router=users.router, prefix='/api/v1/users', tags=['users'],)
app.include_router(router=services.router, prefix='/api/v1/services', tags=['services'],)
app.include_router(router=analytics.router, prefix='/api/v1/analytics', tags=['analytics'],)
app.include_router(router=settings.router, prefix='/api/v1/settings', tags=['settings'],)
app.include_router(router=auth.router, prefix='/api/v1/auth', tags=['auth'],)

@app.on_event("startup")
async def startup():
    asyncio.create_task(monitor_loop())

@app.get('/health_check', status_code=status.HTTP_200_OK)
def health_check():
    return {'status': 'Running'}


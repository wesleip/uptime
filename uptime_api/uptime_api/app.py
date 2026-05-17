import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from uptime_api.database.init_db import init_db
from uptime_api.routers import alerts, analytics, apikeys, audit, auth, events, groups, public, services, settings, users
from uptime_api.services.monitor import monitor_loop


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    task = asyncio.create_task(monitor_loop())
    yield
    task.cancel()


app = FastAPI(lifespan=lifespan)

_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(users.router, prefix="/api/v1/users", tags=["users"])
app.include_router(services.router, prefix="/api/v1/services", tags=["services"])
app.include_router(
    analytics.router, prefix="/api/v1/analytics", tags=["analytics"]
)
app.include_router(settings.router, prefix="/api/v1/settings", tags=["settings"])
app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(events.router, prefix="/api/v1/events", tags=["events"])
app.include_router(public.router, prefix="/api/v1/public", tags=["public"])
app.include_router(alerts.router, prefix="/api/v1/alerts", tags=["alerts"])
app.include_router(audit.router, prefix="/api/v1/audit", tags=["audit"])
app.include_router(groups.router, prefix="/api/v1/groups", tags=["groups"])
app.include_router(apikeys.router, prefix="/api/v1/api-keys", tags=["api-keys"])


@app.get("/health_check")
def health_check():
    return {"status": "Running"}

import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from uptime_api.database.init_db import init_db
from uptime_api.limiter import limiter
from uptime_api.routers import alerts, analytics, apikeys, audit, auth, escalation, events, groups, locations, metrics, public, services, settings, users
from uptime_api.services.monitor import monitor_loop

logger = logging.getLogger(__name__)


def _check_startup_config() -> None:
    """Fail fast on insecure or missing configuration."""
    # SECRET_KEY validation is handled inside auth/jwt.py at import time.
    # Additional startup checks go here.

    db_url = os.getenv("DATABASE_URL", "")
    if "uptime:uptime@" in db_url:
        logger.warning(
            "DATABASE_URL uses default credentials (uptime:uptime). "
            "Change them before deploying to production."
        )

    cookie_insecure = os.getenv("COOKIE_INSECURE", "false").lower() == "true"
    if cookie_insecure:
        logger.warning(
            "COOKIE_INSECURE=true — auth cookies sent over HTTP. "
            "Only acceptable in local development."
        )

    origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
    if "*" in origins:
        logger.warning(
            "ALLOWED_ORIGINS contains '*' — all origins are permitted. "
            "Restrict to your frontend domain in production."
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    _check_startup_config()
    await init_db()
    task = asyncio.create_task(monitor_loop())
    yield
    task.cancel()


app = FastAPI(lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins.split(","),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Requested-With"],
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
app.include_router(escalation.router, prefix="/api/v1/escalation-policies", tags=["escalation"])
app.include_router(metrics.router, prefix="/api/v1/metrics", tags=["metrics"])
app.include_router(locations.router, prefix="/api/v1/locations", tags=["locations"])


@app.get("/health_check")
def health_check():
    return {"status": "Running"}

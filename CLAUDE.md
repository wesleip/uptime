# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Overview

Full-stack uptime monitoring application. The **frontend** (React/TypeScript/Vite) displays service health dashboards; the **backend** (`uptime_api`, FastAPI/Python) continuously monitors HTTP services and stores results in PostgreSQL.

## Commands

### Frontend (`/frontend`)

```bash
npm run dev       # Start Vite dev server on http://localhost:5173
npm run build     # TypeScript compile + Vite production build
npm run lint      # Run ESLint
npm run preview   # Preview production build
```

### Backend (`/uptime_api`)

```bash
poetry install                                   # Install dependencies
cp .env.example .env                             # Create local env file (edit as needed)
poetry run alembic upgrade head                  # Apply database migrations
poetry run uvicorn uptime_api.app:app --reload   # Start dev server on http://localhost:8000
```

### Database (local dev)

```bash
# Start PostgreSQL via Docker (from project root)
docker compose -f docker-compose.dev.yml up -d

# Stop
docker compose -f docker-compose.dev.yml down
```

### Full stack (production)

```bash
docker compose up --build   # Builds and starts postgres + api + nginx/frontend on port 80
```

## Architecture

### Frontend

React 19 SPA with React Router 7. Authenticated pages are wrapped by a `Layout` component. Key pages: `Dashboard`, `ListServices`, `ServiceDetails`, `ListUsers`, `Analytics`, `Settings`.

- API layer: `frontend/src/services/api.ts` — single Axios instance pointing to `http://localhost:8000`
- Styling: Tailwind CSS 4
- Charts: Recharts
- Icons: Tabler Icons React

### Backend

FastAPI application with routers mounted under `/api/v1`:
- `/api/v1/auth` — login, setup
- `/api/v1/users` — user management
- `/api/v1/services` — service CRUD and health data
- `/api/v1/analytics` — KPI aggregations
- `/api/v1/settings` — global monitoring config
- `/api/v1/events` — event log
- `/api/v1/public` — public status pages (no auth)

**Database** (`uptime_api/database/`): PostgreSQL via SQLAlchemy async + asyncpg. Schema managed with Alembic (`migrations/versions/`). Connection string via `DATABASE_URL` env var (default: `postgresql+asyncpg://uptime:uptime@localhost:5432/uptime`).

**Authentication**: JWT (HS256) via PyJWT. Passwords hashed with bcrypt. Routes protected via `get_current_user` / `require_admin` FastAPI dependencies in `uptime_api/auth/dependencies.py`. Secret key via `SECRET_KEY` env var.

**Monitor loop** (`uptime_api/services/monitor.py`): An async background task launched at app startup. It polls registered HTTP/TCP services using `httpx` with configurable interval, timeout, and retries (defaults: 10 s interval, 5 s timeout, 3 retries).

CORS is configured via `ALLOWED_ORIGINS` env var (default: `http://localhost:5173`).

### Status model

Service health is one of `UP`, `DEGRADED`, or `DOWN`. Status changes are recorded as **events**. Each poll creates a **check** record with status, latency, and timestamp.

### Key env vars (`uptime_api/.env`)

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://uptime:uptime@localhost:5432/uptime` | Async PostgreSQL URL |
| `SECRET_KEY` | `change-me-in-production-please` | JWT signing key — **change in production** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | Token TTL (8 hours) |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | CORS origins (comma-separated) |
| `SEED_ADMIN` | `false` | Set `true` to seed a default admin on first start |

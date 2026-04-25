# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Overview

Full-stack uptime monitoring application. The **frontend** (React/TypeScript/Vite) displays service health dashboards; the **backend** (`uptime_api`, FastAPI/Python) continuously monitors HTTP services and stores results in memory.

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
poetry install                                              # Install dependencies
poetry run uvicorn uptime_api.app:app --reload             # Start dev server on http://localhost:8000
poetry run uvicorn uptime_api.app:app --reload --port 8000 # Explicit port
```

## Architecture

### Frontend

React 19 SPA with React Router 7. Authenticated pages are wrapped by a `Layout` component. Key pages: `Dashboard`, `ListServices`, `ServiceDetails`, `ListUsers`, `Analytics`, `Settings`.

- API layer: `frontend/src/services/api.ts` — single Axios instance pointing to `http://localhost:8000`
- Styling: Tailwind CSS 4
- Charts: Recharts
- Icons: Tabler Icons React

### Backend

FastAPI application with two API routers mounted under `/api/v1`:
- `/api/v1/users` — user management
- `/api/v1/services` — service CRUD and health data

**In-memory database** (`uptime_api/database.py`): A `Database` class holds collections for services, users, checks, and events. There is no persistent storage — all data resets on restart.

**Monitor loop** (`uptime_api/services/monitor.py`): An async background task launched at app startup. It polls registered HTTP services using `httpx` with:
- 5-second timeout per request
- Up to 3 retries before marking DOWN
- Latency thresholds: UP < 200 ms, DEGRADED 200–800 ms, DOWN > 800 ms

CORS is configured to allow `http://localhost:5173`.

### Status model

Service health is one of `UP`, `DEGRADED`, or `DOWN`. Status changes are recorded as **events** (auto-incrementing IDs). Each poll creates a **check** record with status, latency, and timestamp (Brazil UTC-3 timezone).

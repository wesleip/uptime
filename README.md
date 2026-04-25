# Uptime Monitor

Full-stack uptime monitoring application. The backend continuously polls HTTP services and stores results in memory; the frontend displays service health dashboards with real-time updates.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Tabler Icons |
| Backend | FastAPI (Python), httpx, asyncio, Poetry |
| Storage | In-memory (resets on restart — PostgreSQL migration pending) |
| Routing | React Router v7 |

---

## Quick Start

### Backend

```bash
cd uptime_api
poetry install
poetry run uvicorn uptime_api.app:app --reload --port 8000
```

API available at `http://localhost:8000`. Docs at `http://localhost:8000/docs`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

App available at `http://localhost:5173`.

---

## Implemented Features

### Core Monitoring

- **Service CRUD** — create, edit, delete HTTP services via REST API
- **Monitor loop** — async background task polls all services; 1-second tick with per-service interval scheduling
- **Status model** — `UP` (< 200 ms), `DEGRADED` (200–800 ms), `DOWN` (> 800 ms or error), `PAUSED`, `MAINTENANCE`
- **Retry logic** — up to 3 retries before marking a service DOWN
- **5-second HTTP timeout** per check request

### Tags

- Services can have multiple tags (stored as a list)
- Tag filter bar in the Services list page — dynamically appears when services have tags
- Tags shown as chips on `ServiceCard` (up to 3, with overflow count)

### Maintenance Windows

- Per-service scheduled maintenance windows (start datetime, end datetime, optional reason)
- Monitor skips HTTP check and sets status to `MAINTENANCE` during active windows
- Managed via `ServiceDetails` page: list current windows, create new (datetime pickers + reason field), delete

### SSL Certificate Info

- SSL expiry date stored per service (`ssl_expires_at` field)
- Checked at most once per hour (throttled via `ssl_last_checked` timestamp)
- `ServiceCard` shows SSL warning badge: yellow when ≤ 30 days, red when ≤ 7 days
- `ServiceDetails` shows full expiry date with color-coded status

### Uptime Periods

- `/api/v1/services/{id}/summary?period=24h|7d|30d|all` endpoint
- Summary card in `ServiceDetails` has tab switcher (24h / 7d / 30d / all)
- Displays uptime %, total checks, downtime events for selected period

### Advanced HTTP Configuration

Per-service overrides (fall back to global settings when `null`):

| Field | Description |
|---|---|
| `method` | HTTP method (GET, POST, HEAD, etc.) |
| `expected_status_codes` | List of acceptable status codes (default: 2xx) |
| `keyword_check` | String that must appear in response body |
| `request_headers` | Custom headers as JSON object |
| `request_body` | Request body string |
| `check_interval` | Poll frequency in seconds |
| `timeout` | Per-request timeout in seconds |

All configured via the `ServiceDetails` page check configuration section.

### Authentication

- `POST /api/v1/auth/login` — matches by email, returns `{id, username, email, area}`
- Frontend `Login` page calls this endpoint and saves user to `localStorage`
- Logged-in user name and area displayed above logout button in the Sidebar
- Session persists across page refreshes via `localStorage.getItem("currentUser")`

> **Note:** Password is not currently stored or validated. See Pending Work below.

### Dark Mode

- Toggle button (sun/moon) in the page Header
- `.dark` class on `<html>` overrides all Tailwind CSS custom property tokens — no `dark:` variants needed
- Persisted to `localStorage`; defaults to `prefers-color-scheme` on first visit
- Anti-flash inline script in `index.html` applies `.dark` synchronously before React hydrates
- Recharts charts themed dynamically via `useTheme()` (tooltip background, axis tick color, grid stroke)

### UI / UX Polish

- Consistent `rounded-lg` radius everywhere
- Status pills use opacity approach (`bg-success/15 text-success`) — works in both light and dark without overrides
- `ServiceCard` hover overlay ("View details →") with blur + fade transition
- Analytics page: responsive KPI grid, donut PieChart with legend, latency history chart, service table
- Dashboard MetricCards: label + value layout, icon top-right, surface card style
- All table headers: `uppercase tracking-wide text-xs font-medium`
- Delete confirmation dialog in Users list
- Input placeholder color uses `placeholder:text-secondary-light` — readable in dark mode

---

## API Endpoints

```
POST   /api/v1/auth/login
GET    /api/v1/users/
POST   /api/v1/users/
PUT    /api/v1/users/{id}
DELETE /api/v1/users/{id}

GET    /api/v1/services/
POST   /api/v1/services/
GET    /api/v1/services/{id}
PUT    /api/v1/services/{id}
DELETE /api/v1/services/{id}
GET    /api/v1/services/{id}/checks
GET    /api/v1/services/{id}/events
GET    /api/v1/services/{id}/summary?period=24h|7d|30d|all
GET    /api/v1/services/{id}/ssl
POST   /api/v1/services/{id}/maintenance
DELETE /api/v1/services/{id}/maintenance/{window_id}
PUT    /api/v1/services/{id}/pause
PUT    /api/v1/services/{id}/resume
GET    /api/v1/services/settings
PUT    /api/v1/services/settings
```

---

## Architecture Notes

- **In-memory database** (`uptime_api/database.py`): `Database` class holds collections for services, users, checks, events, and maintenance windows. All data resets on restart.
- **Settings inheritance**: per-service config fields default to `None`; `_eff(service_val, global_val)` resolves to the global setting when the service field is `None`.
- **Monitor loop** (`uptime_api/services/monitor.py`): 1-second async tick; `_due_for_check()` gates each service by its configured interval; SSL checks run in a thread executor to avoid blocking the event loop.
- **Timezone**: check timestamps stored in Brazil UTC-3 (`America/Sao_Paulo`). Migration to UTC pending.
- **CORS**: configured for `http://localhost:5173` only.
- **Frontend API layer**: single Axios instance at `frontend/src/services/api.ts` pointing to `http://localhost:8000`.

---

## Pending Work (Implementation Order)

These were validated as the next steps — implement in this order to avoid rework:

### 1. PostgreSQL + Alembic

Replace the in-memory `Database` class with SQLAlchemy models and a real Postgres database. Add Alembic for schema migrations. All data currently resets on every backend restart.

### 2. JWT + bcrypt Authentication

- Store hashed passwords with bcrypt on user creation
- Issue signed JWT tokens on login
- Add `Authorization: Bearer <token>` middleware to protect all `/api/v1/` routes
- Add token refresh endpoint

### 3. Environment Variables

- Add `.env` file for `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES`, `CORS_ORIGINS`
- Use Pydantic `BaseSettings` in `uptime_api/config.py` to load and validate env vars
- Remove all hardcoded values from `app.py` and `monitor.py`

### 4. UTC Timezone

- Change all `datetime.now()` calls to `datetime.utcnow()` or `datetime.now(timezone.utc)`
- Store timestamps in UTC; convert to local time only in the frontend display layer
- Remove the hardcoded `America/Sao_Paulo` timezone from check records

### 5. Frontend Error Handling

- Replace silent `console.error` calls with user-visible toast notifications
- Add proper loading and error states to all data-fetching pages
- Handle 401 responses globally in the Axios instance (redirect to login, clear localStorage)

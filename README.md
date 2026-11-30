# Uptime Monitor

Full-stack uptime monitoring application. The backend continuously polls HTTP/TCP/DNS/ICMP/WebSocket services and stores results in PostgreSQL; the frontend displays real-time dashboards, alert management, and public status pages.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Tabler Icons |
| Backend | FastAPI (Python), SQLAlchemy Async, asyncpg, httpx, Poetry |
| Database | PostgreSQL 16 (schema managed with Alembic) |
| Auth | JWT (HS256) in HTTP-only cookie + API Key support |
| Routing | React Router v7 |

---

## Quick Start

### Full stack (Docker)

```bash
docker compose up --build
# App at http://localhost:80
```

### Development

```bash
# 1. Database
docker compose -f docker-compose.dev.yml up -d

# 2. Backend
cd uptime_api
cp .env.example .env          # edit as needed
poetry install
poetry run alembic upgrade head
poetry run uvicorn uptime_api.app:app --reload
# API at http://localhost:8000  •  Swagger at http://localhost:8000/docs

# 3. Frontend
cd frontend
npm install
npm run dev
# UI at http://localhost:5173
```

First access: if no users exist, go to `/setup` to create the first admin.

---

## Features

### Monitoring

- **Monitor types** — HTTP/HTTPS, TCP, ICMP Ping, DNS, WebSocket, Heartbeat (cron/job monitoring)
- **Status model** — `UP` / `DEGRADED` / `DOWN` / `MAINTENANCE` / `PAUSED`
- **Per-service config** — method, expected status codes, keyword check, custom headers, body, interval, timeout, retries
- **Retry logic** — configurable consecutive failures before DOWN
- **SSL certificate monitoring** — expiry tracking with configurable alert threshold
- **Domain expiry monitoring** — WHOIS-based domain expiry check
- **Anomaly detection** — flags DEGRADED when latency > 3× median of last 100 checks
- **Heartbeat monitoring** — unique token URL per service; job must ping within configured interval or service goes DOWN

### Alerting

- **Alert rules** — per-service or global; configurable consecutive failure threshold
- **Alert silences** — suppress notifications for planned maintenance periods
- **Alert acknowledgement** — mark active alerts as acknowledged with username tracking

### Notifications

All channels are configured in **Settings → Notifications**. Slack, Discord, and Microsoft Teams can additionally be overridden per-service.

| Channel | Protocol |
|---------|----------|
| Generic Webhook | POST JSON (customisable template) |
| Slack | Incoming Webhook |
| Discord | Incoming Webhook (embed) |
| Microsoft Teams | Incoming Webhook (MessageCard) |
| Telegram | Bot API (`sendMessage`) |
| PagerDuty | Events API v2 (trigger + auto-resolve) |
| OpsGenie | Alert API (create + auto-close) |
| Email | SMTP |

### Escalation Policies (on-call)

Define multi-step escalation policies that automatically re-notify via additional channels when an alert goes unacknowledged. Each step specifies a channel, target, and delay in minutes. Policies can be scoped to a specific service or applied globally.

### Status Pages

- Public status pages with custom slug, logo, and colour
- Password-protected pages for internal audiences
- Custom domain support (nginx `Host`-header routing)
- Email subscriber notifications on incidents
- Atom 1.0 feed
- Service badge SVG (`/api/v1/public/badge/{id}`)

### Maintenance Windows

- One-off or recurring (iCal RRULE) windows per service
- Status overridden to `MAINTENANCE` during window; monitoring paused

### Analytics

- Uptime %, mean latency, incident count per service
- Latency percentiles (p50 / p95 / p99)
- Uptime heatmap by day/hour
- SLA target tracking per service
- CSV export

### Operations

- Service groups with colour coding
- Dependency graph (depends_on) with cycle detection
- Bulk operations (pause / resume / delete / config)
- Import services from JSON
- Clone service
- Audit log of all admin actions
- API Keys for CI/CD integration
- Kiosk mode (read-only dashboard for wall displays)

---

## Branding

The project ships a neutral, generic logo and colour scheme. Anyone can
rebrand it without forking by editing one file:

```bash
# frontend/public/brand/config.json
{
  "name": "Meu Monitor",
  "primaryColor": "#0F766E",
  "logo": "logo.svg",
  "logoDark": "logo-dark.svg",
  "icon": "icon.svg"
}
```

`docker-compose.yml` mounts that directory into the frontend container, so
editing the file and reloading the browser is enough — no rebuild, no database
migration. Drop your image files next to `config.json` and reference them by
name.

Full reference: [Branding](uptime_api/docs/branding.md).

---

## Environment Variables

All variables are read from `uptime_api/.env` (copy from `.env.example`).

| Variable | Default | Required | Description |
|----------|---------|:--------:|-------------|
| `DATABASE_URL` | `postgresql+asyncpg://uptime:uptime@localhost:5432/uptime` | yes | PostgreSQL connection string |
| `SECRET_KEY` | — | **yes** | JWT signing key — minimum 32 characters. App refuses to start if absent, too short, or a known default |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | no | JWT TTL (8 hours) |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | no | CORS origins, comma-separated |
| `COOKIE_INSECURE` | `false` | no | Set `true` in local dev only to allow HTTP cookies |
| `SEED_ADMIN` | `false` | no | Seeds a default admin on first start |
| `SMTP_HOST` | — | no | SMTP hostname. Empty = email silently skipped |
| `SMTP_PORT` | `587` | no | SMTP port |
| `SMTP_USER` | — | no | SMTP username |
| `SMTP_PASS` | — | no | SMTP password |
| `SMTP_FROM` | `SMTP_USER` | no | From address |

---

## API

Interactive docs: `http://localhost:8000/docs`

Key endpoint groups:

```
/api/v1/auth/            login, logout, setup
/api/v1/services/        CRUD, checks, events, incidents, maintenance
/api/v1/alerts/          alerts, rules, silences
/api/v1/escalation-policies/  on-call escalation policies (admin)
/api/v1/settings/        global monitoring and notification config (admin)
/api/v1/analytics/       KPIs, heatmap, export
/api/v1/status-pages/    public status page management
/api/v1/public/          unauthenticated status page data, heartbeat, badge
/api/v1/users/           user management (admin)
/api/v1/groups/          service groups
/api/v1/api-keys/        API key management
/api/v1/audit/           audit log (admin)
/health_check            liveness probe
```

---

## Security

- JWT in HTTP-only Secure SameSite=strict cookie
- `SECRET_KEY` validated at startup (min 32 chars, no known defaults)
- SSRF protection on all webhook URLs (HTTPS required, private IP ranges blocked)
- Rate limiting on sensitive endpoints (SlowAPI)
- Admin-only routes enforced via `require_admin` dependency
- Batch endpoints require admin (not just authenticated user)
- Audit log for all mutating admin actions

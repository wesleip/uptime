# Uptime Agent

Lightweight remote check agent for [Uptime Monitor](../README.md). Run this on a different network location to eliminate false positives caused by local network issues.

## Quick start

```bash
pip install httpx
```

```bash
UPTIME_API_URL=https://uptime.example.com \
WORKER_TOKEN=uloc_xxxxx \
API_KEY=upk_xxxxx \
python agent.py
```

## Environment variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `UPTIME_API_URL` | yes | `http://localhost:8000` | Base URL of your Uptime Monitor instance |
| `WORKER_TOKEN` | yes | — | Location token (`uloc_...`) from the Locations admin page |
| `API_KEY` | yes | — | API key (`upk_...`) to authenticate service list fetch |
| `CHECK_INTERVAL` | no | `30` | Seconds between full scan cycles |
| `REQUEST_TIMEOUT` | no | `10` | Timeout per HTTP check in seconds |

## Setup

1. In the Uptime Monitor admin, go to **Settings → Locations** and create a new location. Copy the generated token (shown once).
2. Generate an API key from your profile or the API Keys settings page.
3. Set `min_locations_down` on any service you want to require multi-location confirmation — for example `2` means both the main monitor *and* this agent must report DOWN before an alert fires.
4. Run the agent with the environment variables above.

## Docker

```dockerfile
FROM python:3.12-slim
WORKDIR /app
RUN pip install httpx
COPY agent.py .
CMD ["python", "agent.py"]
```

```yaml
# docker-compose.yml excerpt
agent-eu:
  build: ./uptime_agent
  environment:
    UPTIME_API_URL: https://uptime.example.com
    WORKER_TOKEN: uloc_xxxxx
    API_KEY: upk_xxxxx
    CHECK_INTERVAL: "30"
```

## How it works

1. Fetches the list of active (non-paused) services from the main API every `CHECK_INTERVAL` seconds.
2. Performs HTTP or TCP checks for each service.
3. Posts results to `POST /api/v1/locations/check-result` using the location token.
4. The main monitor aggregates results from all registered locations. A service goes DOWN only when `min_locations_down` or more locations (including the main monitor) agree.

Unsupported check types (HEARTBEAT, DNS, ICMP, WEBSOCKET) are silently skipped — the main monitor handles those.

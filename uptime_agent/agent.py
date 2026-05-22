"""
Uptime Monitor — Remote Check Agent

Lightweight worker that checks services from a different network location
and posts results back to the main Uptime Monitor API.

Usage:
    python agent.py

Environment variables (required):
    UPTIME_API_URL      Base URL of the main API, e.g. https://uptime.example.com
    WORKER_TOKEN        Location token (uloc_...) obtained from the Locations admin page
    API_KEY             API key (upk_...) used to fetch the service list

Optional:
    CHECK_INTERVAL      Seconds between full scan cycles (default: 30)
    REQUEST_TIMEOUT     HTTP check timeout in seconds (default: 10)
    LOCATION_NAME       Overrides the name recorded in results (default: from token)

The agent fetches the list of non-paused HTTP/TCP services, checks each one,
and posts results to POST /api/v1/locations/check-result.
"""
import asyncio
import os
import socket
import time
from typing import Optional

import httpx

API_URL = os.getenv("UPTIME_API_URL", "http://localhost:8000").rstrip("/")
WORKER_TOKEN = os.getenv("WORKER_TOKEN", "")
API_KEY = os.getenv("API_KEY", "")
CHECK_INTERVAL = int(os.getenv("CHECK_INTERVAL", "30"))
REQUEST_TIMEOUT = int(os.getenv("REQUEST_TIMEOUT", "10"))


def _check_tcp(host: str, port: int, timeout: int) -> dict:
    start = time.perf_counter()
    try:
        sock = socket.create_connection((host, port), timeout=timeout)
        sock.close()
        latency = round((time.perf_counter() - start) * 1000, 2)
        return {"success": True, "latency": latency}
    except Exception as e:
        latency = round((time.perf_counter() - start) * 1000, 2)
        return {"success": False, "latency": latency, "error": str(e)}


async def _check_http(client: httpx.AsyncClient, service: dict) -> dict:
    url = service.get("url", "")
    method = (service.get("method") or "GET").upper()
    timeout = REQUEST_TIMEOUT
    start = time.perf_counter()
    try:
        resp = await client.request(method, url, timeout=timeout, follow_redirects=True)
        latency = round((time.perf_counter() - start) * 1000, 2)
        expected = service.get("expected_status_codes") or []
        if expected:
            success = resp.status_code in expected
        else:
            success = resp.status_code < 500
        return {"success": success, "latency": latency, "status_code": resp.status_code}
    except Exception as e:
        latency = round((time.perf_counter() - start) * 1000, 2)
        return {"success": False, "latency": latency, "error": str(e)}


async def _check_service(client: httpx.AsyncClient, service: dict) -> dict:
    mt = (service.get("monitor_type") or "HTTP").upper()
    if mt == "TCP":
        from urllib.parse import urlparse
        parsed = urlparse(service.get("url", ""))
        host = parsed.hostname or service.get("url", "")
        port = service.get("tcp_port") or parsed.port or 80
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, _check_tcp, host, port, REQUEST_TIMEOUT)
    if mt in ("HEARTBEAT", "DNS", "ICMP", "WEBSOCKET"):
        # These types are only meaningful from the main monitor; skip.
        return {"skip": True}
    return await _check_http(client, service)


def _determine_status(result: dict, service: dict) -> tuple[str, Optional[float]]:
    latency = result.get("latency")
    if not result.get("success"):
        return "DOWN", latency
    up_lat = service.get("up_latency") or 200
    degraded_lat = service.get("degraded_latency") or 800
    if latency is not None and latency > degraded_lat:
        return "DEGRADED", latency
    if latency is not None and latency > up_lat:
        return "DEGRADED", latency
    return "UP", latency


async def fetch_services(client: httpx.AsyncClient) -> list:
    headers = {"Authorization": f"Bearer {API_KEY}"}
    try:
        resp = await client.get(f"{API_URL}/api/v1/services/", headers=headers, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        return data.get("services", [])
    except Exception as e:
        print(f"[agent] Failed to fetch services: {e}")
        return []


async def post_result(client: httpx.AsyncClient, service_id: int, status: str, latency: Optional[float]) -> None:
    headers = {"Authorization": f"Bearer {WORKER_TOKEN}"}
    payload = {"service_id": service_id, "status": status, "latency": latency}
    try:
        resp = await client.post(
            f"{API_URL}/api/v1/locations/check-result",
            json=payload,
            headers=headers,
            timeout=10,
        )
        resp.raise_for_status()
    except Exception as e:
        print(f"[agent] Failed to post result for service {service_id}: {e}")


async def run_cycle(client: httpx.AsyncClient) -> None:
    services = await fetch_services(client)
    checkable = [
        s for s in services
        if not s.get("paused")
        and (s.get("monitor_type") or "HTTP").upper() not in ("HEARTBEAT", "DNS", "ICMP", "WEBSOCKET")
    ]

    if not checkable:
        return

    tasks = [_check_service(client, s) for s in checkable]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    post_tasks = []
    for service, result in zip(checkable, results):
        if isinstance(result, Exception):
            print(f"[agent] Check error for {service['name']}: {result}")
            continue
        if result.get("skip"):
            continue
        status_str, latency = _determine_status(result, service)
        post_tasks.append(post_result(client, service["id"], status_str, latency))
        print(f"[agent] {service['name']}: {status_str} ({latency} ms)")

    if post_tasks:
        await asyncio.gather(*post_tasks)


async def main() -> None:
    if not WORKER_TOKEN:
        print("[agent] WORKER_TOKEN not set. Exiting.")
        return
    if not API_KEY:
        print("[agent] API_KEY not set. Exiting.")
        return

    print(f"[agent] Starting. API: {API_URL} | Interval: {CHECK_INTERVAL}s")
    async with httpx.AsyncClient() as client:
        while True:
            try:
                await run_cycle(client)
            except Exception as e:
                print(f"[agent] Cycle error: {e}")
            await asyncio.sleep(CHECK_INTERVAL)


if __name__ == "__main__":
    asyncio.run(main())

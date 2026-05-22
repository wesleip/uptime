"""
Playwright-based screenshot capture for HTTP services that go DOWN.

The screenshot directory is controlled by the SCREENSHOT_DIR env var
(default: /app/screenshots). Up to SCREENSHOT_KEEP_MAX (default 5)
screenshots are retained per service; older ones are deleted automatically.

If playwright is not installed or the browser is unavailable the function
silently returns None — screenshots are purely additive and must never
block the monitor loop.
"""
import glob
import os
import time
from typing import Optional

SCREENSHOT_DIR = os.getenv("SCREENSHOT_DIR", "/app/screenshots")
SCREENSHOT_KEEP_MAX = int(os.getenv("SCREENSHOT_KEEP_MAX", "5"))
SCREENSHOT_TIMEOUT_MS = 20_000


def _cleanup(directory: str, service_id: int) -> None:
    pattern = os.path.join(directory, f"{service_id}_*.png")
    files = sorted(glob.glob(pattern))
    while len(files) > SCREENSHOT_KEEP_MAX:
        try:
            os.remove(files.pop(0))
        except OSError:
            pass


async def take_screenshot(url: str, service_id: int) -> Optional[str]:
    """
    Capture a full-page screenshot of *url* and save it under SCREENSHOT_DIR.
    Returns the absolute file path on success, None on any failure.
    """
    try:
        from playwright.async_api import async_playwright
    except ImportError:
        return None

    try:
        os.makedirs(SCREENSHOT_DIR, exist_ok=True)
    except OSError:
        return None

    ts = int(time.time())
    filename = f"{service_id}_{ts}.png"
    path = os.path.join(SCREENSHOT_DIR, filename)

    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(headless=True, args=["--no-sandbox"])
            context = await browser.new_context(
                viewport={"width": 1280, "height": 800},
                ignore_https_errors=True,
            )
            page = await context.new_page()
            await page.goto(url, timeout=SCREENSHOT_TIMEOUT_MS, wait_until="domcontentloaded")
            await page.screenshot(path=path, full_page=False, timeout=SCREENSHOT_TIMEOUT_MS)
            await browser.close()
        _cleanup(SCREENSHOT_DIR, service_id)
        return path
    except Exception as exc:
        print(f"[screenshot] Failed for service {service_id} ({url}): {exc}")
        return None


def latest_screenshot_path(service_id: int) -> Optional[str]:
    """Return the most recent screenshot path for a service, or None."""
    pattern = os.path.join(SCREENSHOT_DIR, f"{service_id}_*.png")
    files = sorted(glob.glob(pattern))
    return files[-1] if files else None

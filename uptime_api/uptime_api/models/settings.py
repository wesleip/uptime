from dataclasses import dataclass


@dataclass
class Settings:
    check_interval: int = 10
    timeout: int = 5
    max_retries: int = 3
    up_latency: int = 200
    degraded_latency: int = 800
    webhook_url: str = ""
    notify_down: bool = True
    notify_degraded: bool = True
    notify_recovery: bool = True

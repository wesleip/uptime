import ipaddress
import socket
from urllib.parse import urlparse

# Private and link-local ranges that must never be webhook targets
_BLOCKED_NETWORKS = [
    ipaddress.ip_network("127.0.0.0/8"),      # loopback
    ipaddress.ip_network("10.0.0.0/8"),       # RFC 1918
    ipaddress.ip_network("172.16.0.0/12"),    # RFC 1918
    ipaddress.ip_network("192.168.0.0/16"),   # RFC 1918
    ipaddress.ip_network("169.254.0.0/16"),   # link-local / AWS metadata
    ipaddress.ip_network("100.64.0.0/10"),    # shared address space
    ipaddress.ip_network("::1/128"),          # IPv6 loopback
    ipaddress.ip_network("fc00::/7"),         # IPv6 unique local
    ipaddress.ip_network("fe80::/10"),        # IPv6 link-local
]


def validate_webhook_url(url: str | None) -> str | None:
    """Raise ValueError if url is not a safe HTTPS webhook target."""
    if not url:
        return url

    parsed = urlparse(url)

    if parsed.scheme != "https":
        raise ValueError("Webhook URL must use HTTPS.")

    hostname = parsed.hostname
    if not hostname:
        raise ValueError("Webhook URL has no hostname.")

    try:
        # getaddrinfo returns multiple results; check all resolved IPs
        infos = socket.getaddrinfo(hostname, None)
    except socket.gaierror:
        raise ValueError(f"Webhook URL hostname '{hostname}' could not be resolved.")

    for info in infos:
        raw_ip = info[4][0]
        try:
            addr = ipaddress.ip_address(raw_ip)
        except ValueError:
            continue
        for net in _BLOCKED_NETWORKS:
            if addr in net:
                raise ValueError(
                    f"Webhook URL resolves to a private/reserved address ({addr}). "
                    "Only public HTTPS endpoints are allowed."
                )

    return url

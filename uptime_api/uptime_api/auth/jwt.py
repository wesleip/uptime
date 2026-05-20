import os
from datetime import datetime, timedelta, timezone

import jwt

_INSECURE_DEFAULTS = {"change-me-in-production-please", "secret", "changeme", ""}

_raw_key = os.getenv("SECRET_KEY", "")
if not _raw_key:
    raise RuntimeError(
        "SECRET_KEY environment variable is not set. "
        "Generate one with: python -c \"import secrets; print(secrets.token_hex(32))\""
    )
if _raw_key in _INSECURE_DEFAULTS:
    raise RuntimeError(
        "SECRET_KEY is set to a known insecure default. "
        "Generate a strong key with: python -c \"import secrets; print(secrets.token_hex(32))\""
    )
if len(_raw_key) < 32:
    raise RuntimeError(
        f"SECRET_KEY is too short ({len(_raw_key)} chars). Minimum 32 characters required."
    )

SECRET_KEY = _raw_key
ALGORITHM = "HS256"
EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "480"))


def create_access_token(user_id: int) -> str:
    payload = {
        "sub": str(user_id),
        "exp": datetime.now(timezone.utc) + timedelta(minutes=EXPIRE_MINUTES),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])

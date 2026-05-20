from datetime import datetime, timezone
from typing import Optional

from uptime_api.database.models import AuditLogORM, UserORM


def audit(
    db,
    user: UserORM,
    action: str,
    entity_id: Optional[int],
    entity_name: str,
    changes: Optional[dict] = None,
) -> None:
    db.add(
        AuditLogORM(
            user_id=user.id,
            username=user.username,
            action=action,
            entity_id=entity_id,
            entity_name=entity_name,
            changes=changes or None,
            created_at=datetime.now(timezone.utc),
        )
    )

from typing import Any, Optional
from apps.accounts.models import AuditLog


def get_client_ip(request) -> Optional[str]:
    """Extract client IP address safely from request headers."""
    if not request:
        return None
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def log_audit(
    user,
    action: str,
    entity_type: str,
    entity_id: Any = "",
    description: str = "",
    metadata: Optional[dict] = None,
    request=None,
) -> AuditLog:
    """Create a persistent audit log entry."""
    return AuditLog.objects.create(
        user=user if getattr(user, "is_authenticated", False) else None,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else "",
        description=description,
        metadata=metadata or {},
        ip_address=get_client_ip(request),
    )

from rest_framework.permissions import BasePermission
from apps.accounts.models import User


class RoleBasedPermission(BasePermission):
    """
    Enforces role-based authorization on DRF views and viewsets.
    ADMIN always has full access. Views can specify:
      - action_roles: dict mapping DRF action name (or 'default') to iterable of roles
      - allowed_roles: iterable of roles (for APIView or uniform ViewSets)
    """

    message = "You do not have permission to perform this action for your assigned role."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated or not user.is_active:
            return False

        if user.role == User.Role.ADMIN or user.is_superuser:
            return True

        action_roles = getattr(view, "action_roles", None)
        if action_roles is not None:
            action = getattr(view, "action", None) or request.method.lower()
            allowed = action_roles.get(action, action_roles.get("default", ()))
            return user.role in allowed

        allowed_roles = getattr(view, "allowed_roles", None)
        if allowed_roles is not None:
            return user.role in allowed_roles

        return False


class IsAdminUserRole(BasePermission):
    """Allows access strictly to ADMIN role users."""

    message = "Administrator privileges are required for this action."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.role == User.Role.ADMIN or user.is_superuser)
        )

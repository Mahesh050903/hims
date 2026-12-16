from rest_framework import generics, permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView
from apps.accounts.models import AuditLog, User
from apps.accounts.permissions import IsAdminUserRole
from apps.accounts.serializers import (
    AuditLogSerializer,
    LoginSerializer,
    LogoutSerializer,
    UserCreateUpdateSerializer,
    UserSerializer,
)
from apps.accounts.services import log_audit


class LoginView(APIView):
    """Authenticate user with credentials and issue JWT access & refresh tokens."""

    permission_classes = [permissions.AllowAny]
    serializer_class = LoginSerializer

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        refresh = RefreshToken.for_user(user)
        log_audit(
            user=user,
            action="USER_LOGIN",
            entity_type="User",
            entity_id=user.id,
            description=f"User {user.username} logged in ({user.role})",
            request=request,
        )
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class CustomTokenRefreshView(TokenRefreshView):
    """Refresh JWT access token."""
    permission_classes = [permissions.AllowAny]


class LogoutView(APIView):
    """Blacklist the provided refresh token on logout."""

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = LogoutSerializer

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data["refresh"])
            token.blacklist()
        except TokenError:
            return Response(
                {"detail": "Invalid or expired refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        log_audit(
            user=request.user,
            action="USER_LOGOUT",
            entity_type="User",
            entity_id=request.user.id,
            description=f"User {request.user.username} logged out",
            request=request,
        )
        return Response({"detail": "Successfully logged out."}, status=status.HTTP_200_OK)


class MeView(APIView):
    """Return currently authenticated user profile."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)


class UserViewSet(viewsets.ModelViewSet):
    """Admin-only user management endpoint."""

    queryset = User.objects.all()
    permission_classes = [IsAdminUserRole]
    search_fields = ["username", "email", "full_name", "phone"]
    filterset_fields = ["role", "is_active"]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return UserCreateUpdateSerializer
        return UserSerializer


class AuditLogListView(generics.ListAPIView):
    """Admin-only audit log viewer."""

    queryset = AuditLog.objects.select_related("user").all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdminUserRole]
    search_fields = ["action", "entity_type", "entity_id", "description", "user__username"]
    filterset_fields = ["action", "entity_type"]

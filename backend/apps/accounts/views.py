import re
from django.conf import settings
from django.db import transaction
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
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
    GoogleAuthSerializer,
    LoginSerializer,
    LogoutSerializer,
    RegisterSerializer,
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


class RegisterView(APIView):
    """Register a new staff account (defaults to RECEPTION role) and issue JWT tokens."""

    permission_classes = [permissions.AllowAny]
    serializer_class = RegisterSerializer

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        log_audit(
            user=user,
            action="USER_REGISTERED",
            entity_type="User",
            entity_id=user.id,
            description=f"Self-registered user {user.username} ({user.role})",
            request=request,
        )
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


def _unique_username_from_email(email: str) -> str:
    base = re.sub(r"[^a-zA-Z0-9_]", "_", email.split("@")[0])[:24] or "user"
    candidate = base
    suffix = 1
    while User.objects.filter(username__iexact=candidate).exists():
        candidate = f"{base[:20]}_{suffix}"
        suffix += 1
    return candidate


class GoogleAuthConfigView(APIView):
    """Expose public Google OAuth Client ID configuration status."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        client_id = getattr(settings, "GOOGLE_CLIENT_ID", "") or ""
        return Response({"enabled": bool(client_id), "client_id": client_id})


class GoogleAuthView(APIView):
    """Verify Google ID token credential, sign in or register user, and issue JWT tokens."""

    permission_classes = [permissions.AllowAny]
    serializer_class = GoogleAuthSerializer

    def post(self, request):
        client_id = getattr(settings, "GOOGLE_CLIENT_ID", "") or ""
        if not client_id:
            return Response(
                {"detail": "Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID)."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        serializer = GoogleAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        credential = serializer.validated_data["credential"]

        try:
            idinfo = google_id_token.verify_oauth2_token(
                credential,
                google_requests.Request(),
                client_id,
            )
        except Exception:
            return Response(
                {"detail": "Invalid or expired Google credential token."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if idinfo.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
            return Response({"detail": "Invalid Google token issuer."}, status=status.HTTP_400_BAD_REQUEST)

        email = (idinfo.get("email") or "").strip().lower()
        if not email or not idinfo.get("email_verified"):
            return Response(
                {"detail": "Google account email is missing or not verified."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        full_name = (idinfo.get("name") or email.split("@")[0]).strip()

        with transaction.atomic():
            user = User.objects.filter(email__iexact=email).first()
            is_new_user = False
            if not user:
                is_new_user = True
                user = User(
                    username=_unique_username_from_email(email),
                    email=email,
                    full_name=full_name,
                    role=User.Role.RECEPTION,
                    is_active=True,
                )
                user.set_unusable_password()
                user.save()
            elif not user.is_active:
                return Response(
                    {"detail": "This account has been deactivated."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        refresh = RefreshToken.for_user(user)
        log_audit(
            user=user,
            action="USER_REGISTERED_GOOGLE" if is_new_user else "USER_LOGIN_GOOGLE",
            entity_type="User",
            entity_id=user.id,
            description=f"Google OAuth {'registration' if is_new_user else 'login'} for {user.email}",
            request=request,
        )
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserSerializer(user).data,
                "is_new_user": is_new_user,
            },
            status=status.HTTP_201_CREATED if is_new_user else status.HTTP_200_OK,
        )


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

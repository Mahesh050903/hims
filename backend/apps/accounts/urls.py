from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.accounts.views import (
    AuditLogListView,
    CustomTokenRefreshView,
    GoogleAuthConfigView,
    GoogleAuthView,
    LoginView,
    LogoutView,
    MeView,
    RegisterView,
    UserViewSet,
)

router = DefaultRouter()
router.register("users", UserViewSet, basename="user")

urlpatterns = [
    path("login/", LoginView.as_view(), name="auth-login"),
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("google/", GoogleAuthView.as_view(), name="auth-google"),
    path("google/config/", GoogleAuthConfigView.as_view(), name="auth-google-config"),
    path("refresh/", CustomTokenRefreshView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("audit-logs/", AuditLogListView.as_view(), name="audit-logs"),
    path("", include(router.urls)),
]

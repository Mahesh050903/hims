from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.beds.views import WardViewSet

router = DefaultRouter()
router.register("", WardViewSet, basename="ward")

urlpatterns = [
    path("", include(router.urls)),
]

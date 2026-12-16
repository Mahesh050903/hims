from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.discharges.views import DischargeViewSet

router = DefaultRouter()
router.register("", DischargeViewSet, basename="discharge")

urlpatterns = [
    path("", include(router.urls)),
]

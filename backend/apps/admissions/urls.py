from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.admissions.views import AdmissionViewSet

router = DefaultRouter()
router.register("", AdmissionViewSet, basename="admission")

urlpatterns = [
    path("", include(router.urls)),
]

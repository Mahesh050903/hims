from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.doctors.views import DepartmentViewSet, DoctorViewSet

router = DefaultRouter()
router.register("departments", DepartmentViewSet, basename="department")
router.register("", DoctorViewSet, basename="doctor")

urlpatterns = [
    path("", include(router.urls)),
]

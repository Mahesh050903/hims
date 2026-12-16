from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.consultations.views import ConsultationViewSet

router = DefaultRouter()
router.register("", ConsultationViewSet, basename="consultation")

urlpatterns = [
    path("", include(router.urls)),
]

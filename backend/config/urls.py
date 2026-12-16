from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from apps.dashboard.views import HealthCheckView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", HealthCheckView.as_view(), name="health-check"),
    # API Documentation
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    # Authentication & Users
    path("api/auth/", include("apps.accounts.urls")),
    # Core Clinical & Operational Modules
    path("api/patients/", include("apps.patients.urls")),
    path("api/doctors/", include("apps.doctors.urls")),
    path("api/appointments/", include("apps.appointments.urls")),
    path("api/consultations/", include("apps.consultations.urls")),
    path("api/admissions/", include("apps.admissions.urls")),
    path("api/beds/", include("apps.beds.urls")),
    path("api/wards/", include("apps.beds.ward_urls")),
    path("api/bills/", include("apps.billing.urls")),
    path("api/payments/", include("apps.billing.payment_urls")),
    path("api/discharges/", include("apps.discharges.urls")),
    path("api/lab/", include("apps.lab.urls")),
    path("api/dashboard/", include("apps.dashboard.urls")),
    path("api/reports/", include("apps.dashboard.report_urls")),
]

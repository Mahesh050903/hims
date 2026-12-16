from django.urls import path
from apps.dashboard.views import (
    DashboardAppointmentsView,
    DashboardRevenueView,
    DashboardStatsView,
)

urlpatterns = [
    path("stats/", DashboardStatsView.as_view(), name="dashboard-stats"),
    path("appointments/", DashboardAppointmentsView.as_view(), name="dashboard-appointments"),
    path("revenue/", DashboardRevenueView.as_view(), name="dashboard-revenue"),
]

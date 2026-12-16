from django.urls import path
from apps.dashboard.views import ReportsView

urlpatterns = [
    path("<str:report_type>/", ReportsView.as_view(), name="reports-detail"),
]

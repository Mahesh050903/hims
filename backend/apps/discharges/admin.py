from django.contrib import admin
from apps.discharges.models import Discharge


@admin.register(Discharge)
class DischargeAdmin(admin.ModelAdmin):
    list_display = ("discharge_number", "patient", "admission", "discharge_status", "discharge_date")
    list_filter = ("discharge_status",)

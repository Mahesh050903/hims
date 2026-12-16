from django.contrib import admin
from apps.lab.models import LabTestOrder


@admin.register(LabTestOrder)
class LabTestOrderAdmin(admin.ModelAdmin):
    list_display = ("order_number", "patient", "doctor", "test_name", "priority", "status")
    list_filter = ("status", "priority", "test_category")

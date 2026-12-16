from django.contrib import admin
from apps.patients.models import Patient


@admin.register(Patient)
class PatientAdmin(admin.ModelAdmin):
    list_display = ("uhid", "full_name", "gender", "phone", "registration_date")
    search_fields = ("uhid", "full_name", "phone")
    list_filter = ("gender", "blood_group")

from django.contrib import admin
from apps.admissions.models import Admission


@admin.register(Admission)
class AdmissionAdmin(admin.ModelAdmin):
    list_display = ("admission_number", "patient", "attending_doctor", "status", "admission_date")
    list_filter = ("status", "department")
    search_fields = ("admission_number", "patient__full_name")

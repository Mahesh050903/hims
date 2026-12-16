from django.contrib import admin
from apps.appointments.models import Appointment


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ("appointment_number", "patient", "doctor", "appointment_date", "time_slot", "status")
    list_filter = ("status", "appointment_date", "department")
    search_fields = ("appointment_number", "patient__full_name", "doctor__full_name")

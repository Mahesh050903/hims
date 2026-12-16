from django.contrib import admin
from apps.beds.models import Bed, BedAllocation, Ward


@admin.register(Ward)
class WardAdmin(admin.ModelAdmin):
    list_display = ("ward_code", "name", "ward_type", "floor", "is_active")


@admin.register(Bed)
class BedAdmin(admin.ModelAdmin):
    list_display = ("bed_code", "bed_number", "ward", "room_number", "daily_charge", "status")
    list_filter = ("ward", "status", "bed_type")


@admin.register(BedAllocation)
class BedAllocationAdmin(admin.ModelAdmin):
    list_display = ("admission", "bed", "allocated_at", "released_at", "is_active")
    list_filter = ("is_active",)

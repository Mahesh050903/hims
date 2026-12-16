from django.contrib import admin
from apps.billing.models import Bill, BillItem, Payment


class BillItemInline(admin.TabularInline):
    model = BillItem
    extra = 1


@admin.register(Bill)
class BillAdmin(admin.ModelAdmin):
    list_display = ("bill_number", "patient", "grand_total", "total_paid", "outstanding_balance", "payment_status")
    list_filter = ("payment_status", "bill_date")
    inlines = [BillItemInline]


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("payment_number", "bill", "amount", "payment_mode", "payment_date")
    list_filter = ("payment_mode",)

from decimal import Decimal
from django.db import models, transaction
from django.utils import timezone


class Bill(models.Model):
    """Itemized hospital bill for OPD or IPD services."""

    class PaymentStatus(models.TextChoices):
        UNPAID = "UNPAID", "Unpaid"
        PARTIALLY_PAID = "PARTIALLY_PAID", "Partially Paid"
        PAID = "PAID", "Paid"

    bill_number = models.CharField(max_length=32, unique=True, editable=False, db_index=True)
    patient = models.ForeignKey(
        "patients.Patient",
        on_delete=models.PROTECT,
        related_name="bills",
    )
    admission = models.ForeignKey(
        "admissions.Admission",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="bills",
    )
    appointment = models.ForeignKey(
        "appointments.Appointment",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="bills",
    )
    bill_date = models.DateField(default=timezone.localdate, db_index=True)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    tax = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    grand_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_paid = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    outstanding_balance = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.UNPAID,
        db_index=True,
    )
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_bills",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-bill_date", "-created_at"]
        indexes = [
            models.Index(fields=["payment_status", "bill_date"]),
        ]

    @classmethod
    def generate_number(cls) -> str:
        year = timezone.localdate().year
        prefix = f"INV-{year}-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(bill_number__startswith=prefix)
                .order_by("-bill_number")
                .first()
            )
            if last:
                try:
                    seq = int(last.bill_number.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:04d}"

    def save(self, *args, **kwargs):
        if not self.bill_number:
            self.bill_number = self.generate_number()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.bill_number} - {self.patient.full_name} ({self.payment_status})"


class BillItem(models.Model):
    """Line item belonging to a hospital bill."""

    class Category(models.TextChoices):
        CONSULTATION = "CONSULTATION", "Consultation"
        ROOM_BED = "ROOM_BED", "Room / Bed Charges"
        PROCEDURE = "PROCEDURE", "Procedure"
        LABORATORY = "LABORATORY", "Laboratory"
        PHARMACY = "PHARMACY", "Pharmacy"
        OTHER = "OTHER", "Other Charges"

    bill = models.ForeignKey(Bill, on_delete=models.CASCADE, related_name="items")
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    description = models.CharField(max_length=255)
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    total_price = models.DecimalField(max_digits=12, decimal_places=2, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]

    def save(self, *args, **kwargs):
        self.total_price = (Decimal(self.quantity) * Decimal(self.unit_price)).quantize(
            Decimal("0.01")
        )
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.category}: {self.description} (x{self.quantity})"


class Payment(models.Model):
    """Payment transaction recorded against a hospital bill."""

    class Mode(models.TextChoices):
        CASH = "CASH", "Cash"
        CARD = "CARD", "Card"
        UPI = "UPI", "UPI"
        BANK_TRANSFER = "BANK_TRANSFER", "Bank Transfer"

    payment_number = models.CharField(max_length=32, unique=True, editable=False, db_index=True)
    bill = models.ForeignKey(Bill, on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_mode = models.CharField(max_length=20, choices=Mode.choices, default=Mode.CASH)
    transaction_reference = models.CharField(max_length=120, blank=True)
    payment_date = models.DateTimeField(default=timezone.now, db_index=True)
    notes = models.TextField(blank=True)
    received_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="received_payments",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-payment_date"]

    @classmethod
    def generate_number(cls) -> str:
        year = timezone.localdate().year
        prefix = f"PAY-{year}-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(payment_number__startswith=prefix)
                .order_by("-payment_number")
                .first()
            )
            if last:
                try:
                    seq = int(last.payment_number.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:04d}"

    def save(self, *args, **kwargs):
        if not self.payment_number:
            self.payment_number = self.generate_number()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.payment_number} - {self.amount} ({self.payment_mode})"

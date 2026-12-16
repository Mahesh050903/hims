from decimal import Decimal
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone


class Ward(models.Model):
    """Hospital ward grouping beds."""

    class WardType(models.TextChoices):
        GENERAL = "GENERAL", "General Ward"
        SEMI_PRIVATE = "SEMI_PRIVATE", "Semi-Private"
        PRIVATE = "PRIVATE", "Private"
        ICU = "ICU", "ICU"
        NICU = "NICU", "NICU"
        MATERNITY = "MATERNITY", "Maternity"
        EMERGENCY = "EMERGENCY", "Emergency"

    ward_code = models.CharField(max_length=20, unique=True, editable=False, db_index=True)
    name = models.CharField(max_length=120, unique=True)
    ward_type = models.CharField(max_length=20, choices=WardType.choices, default=WardType.GENERAL)
    floor = models.CharField(max_length=50)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    @classmethod
    def generate_ward_code(cls) -> str:
        prefix = "WRD-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(ward_code__startswith=prefix)
                .order_by("-ward_code")
                .first()
            )
            if last:
                try:
                    seq = int(last.ward_code.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:03d}"

    def save(self, *args, **kwargs):
        if not self.ward_code:
            self.ward_code = self.generate_ward_code()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.ward_code} - {self.name}"


class Bed(models.Model):
    """Individual hospital bed belonging to a ward."""

    class Status(models.TextChoices):
        AVAILABLE = "AVAILABLE", "Available"
        OCCUPIED = "OCCUPIED", "Occupied"
        CLEANING = "CLEANING", "Cleaning"
        MAINTENANCE = "MAINTENANCE", "Maintenance"

    class BedType(models.TextChoices):
        STANDARD = "STANDARD", "Standard"
        ICU = "ICU", "ICU"
        VENTILATOR = "VENTILATOR", "Ventilator"
        PEDIATRIC = "PEDIATRIC", "Pediatric"
        MATERNITY = "MATERNITY", "Maternity"

    bed_code = models.CharField(max_length=24, unique=True, editable=False, db_index=True)
    bed_number = models.CharField(max_length=30)
    ward = models.ForeignKey(Ward, on_delete=models.PROTECT, related_name="beds")
    room_number = models.CharField(max_length=30)
    bed_type = models.CharField(max_length=20, choices=BedType.choices, default=BedType.STANDARD)
    daily_charge = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("1500.00"),
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.AVAILABLE,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["ward__name", "bed_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["ward", "bed_number"],
                name="unique_bed_number_per_ward",
            )
        ]

    @classmethod
    def generate_bed_code(cls) -> str:
        prefix = "BED-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(bed_code__startswith=prefix)
                .order_by("-bed_code")
                .first()
            )
            if last:
                try:
                    seq = int(last.bed_code.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:04d}"

    def save(self, *args, **kwargs):
        if not self.bed_code:
            self.bed_code = self.generate_bed_code()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.ward.name} / {self.bed_number} ({self.status})"


class BedAllocation(models.Model):
    """Tracks bed assignment history and active allocation per admission/bed."""

    admission = models.ForeignKey(
        "admissions.Admission",
        on_delete=models.PROTECT,
        related_name="bed_allocations",
    )
    bed = models.ForeignKey(
        Bed,
        on_delete=models.PROTECT,
        related_name="allocations",
    )
    allocated_at = models.DateTimeField(default=timezone.now)
    released_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    allocated_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="bed_allocations_made",
    )
    released_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="bed_allocations_released",
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-allocated_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["bed"],
                condition=Q(is_active=True),
                name="unique_active_allocation_per_bed",
            ),
            models.UniqueConstraint(
                fields=["admission"],
                condition=Q(is_active=True),
                name="unique_active_allocation_per_admission",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.admission.admission_number} -> {self.bed.bed_number} (active={self.is_active})"

from django.db import models, transaction
from django.utils import timezone


class LabTestOrder(models.Model):
    """Laboratory investigation order and result tracking."""

    class Priority(models.TextChoices):
        ROUTINE = "ROUTINE", "Routine"
        URGENT = "URGENT", "Urgent"
        STAT = "STAT", "STAT"

    class Status(models.TextChoices):
        ORDERED = "ORDERED", "Ordered"
        SAMPLE_COLLECTED = "SAMPLE_COLLECTED", "Sample Collected"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    order_number = models.CharField(max_length=32, unique=True, editable=False, db_index=True)
    patient = models.ForeignKey(
        "patients.Patient",
        on_delete=models.PROTECT,
        related_name="lab_orders",
    )
    doctor = models.ForeignKey(
        "doctors.Doctor",
        on_delete=models.PROTECT,
        related_name="lab_orders",
    )
    consultation = models.ForeignKey(
        "consultations.Consultation",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lab_orders",
    )
    admission = models.ForeignKey(
        "admissions.Admission",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lab_orders",
    )
    test_name = models.CharField(max_length=150)
    test_category = models.CharField(max_length=100, default="Pathology")
    priority = models.CharField(max_length=20, choices=Priority.choices, default=Priority.ROUTINE)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ORDERED,
        db_index=True,
    )
    result_summary = models.TextField(blank=True)
    result_notes = models.TextField(blank=True)
    ordered_at = models.DateTimeField(auto_now_add=True, db_index=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    updated_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="updated_lab_orders",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-ordered_at"]

    @classmethod
    def generate_number(cls) -> str:
        year = timezone.localdate().year
        prefix = f"LAB-{year}-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(order_number__startswith=prefix)
                .order_by("-order_number")
                .first()
            )
            if last:
                try:
                    seq = int(last.order_number.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:04d}"

    def save(self, *args, **kwargs):
        if not self.order_number:
            self.order_number = self.generate_number()
        if self.status == self.Status.COMPLETED and not self.completed_at:
            self.completed_at = timezone.now()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.order_number} - {self.test_name} ({self.status})"

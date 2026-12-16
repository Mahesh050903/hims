from django.db import models, transaction
from django.utils import timezone


class Discharge(models.Model):
    """Patient IPD discharge record."""

    class Status(models.TextChoices):
        COMPLETED = "COMPLETED", "Completed"
        ADMIN_OVERRIDE = "ADMIN_OVERRIDE", "Admin Override"

    discharge_number = models.CharField(max_length=32, unique=True, editable=False, db_index=True)
    patient = models.ForeignKey(
        "patients.Patient",
        on_delete=models.PROTECT,
        related_name="discharges",
    )
    admission = models.OneToOneField(
        "admissions.Admission",
        on_delete=models.PROTECT,
        related_name="discharge",
    )
    discharge_date = models.DateTimeField(default=timezone.now, db_index=True)
    final_diagnosis = models.TextField()
    discharge_summary = models.TextField()
    medication_advice = models.TextField(blank=True)
    follow_up_instructions = models.TextField(blank=True)
    discharge_status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.COMPLETED,
    )
    override_reason = models.TextField(blank=True)
    discharged_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="processed_discharges",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-discharge_date"]

    @classmethod
    def generate_number(cls) -> str:
        year = timezone.localdate().year
        prefix = f"DSC-{year}-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(discharge_number__startswith=prefix)
                .order_by("-discharge_number")
                .first()
            )
            if last:
                try:
                    seq = int(last.discharge_number.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:04d}"

    def save(self, *args, **kwargs):
        if not self.discharge_number:
            self.discharge_number = self.generate_number()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.discharge_number} - {self.patient.full_name}"

from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone


class Admission(models.Model):
    """Inpatient Department (IPD) admission record."""

    class Status(models.TextChoices):
        ADMITTED = "ADMITTED", "Admitted"
        DISCHARGED = "DISCHARGED", "Discharged"
        CANCELLED = "CANCELLED", "Cancelled"

    admission_number = models.CharField(max_length=32, unique=True, editable=False, db_index=True)
    patient = models.ForeignKey(
        "patients.Patient",
        on_delete=models.PROTECT,
        related_name="admissions",
    )
    attending_doctor = models.ForeignKey(
        "doctors.Doctor",
        on_delete=models.PROTECT,
        related_name="admissions",
    )
    department = models.ForeignKey(
        "doctors.Department",
        on_delete=models.PROTECT,
        related_name="admissions",
    )
    admission_date = models.DateTimeField(default=timezone.now, db_index=True)
    reason = models.TextField()
    notes = models.TextField(blank=True)
    nursing_notes = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ADMITTED,
        db_index=True,
    )
    admitted_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_admissions",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-admission_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["patient"],
                condition=Q(status="ADMITTED"),
                name="unique_active_admission_per_patient",
            )
        ]
        indexes = [
            models.Index(fields=["status", "admission_date"]),
        ]

    @classmethod
    def generate_number(cls) -> str:
        year = timezone.localdate().year
        prefix = f"ADM-{year}-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(admission_number__startswith=prefix)
                .order_by("-admission_number")
                .first()
            )
            if last:
                try:
                    seq = int(last.admission_number.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:04d}"

    def save(self, *args, **kwargs):
        if not self.department_id and self.attending_doctor_id:
            self.department = self.attending_doctor.department
        if not self.admission_number:
            self.admission_number = self.generate_number()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.admission_number} - {self.patient.full_name} ({self.status})"

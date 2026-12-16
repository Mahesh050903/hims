from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone


class Appointment(models.Model):
    """OPD appointment connecting Patient, Doctor, Department, and Time Slot."""

    class Status(models.TextChoices):
        BOOKED = "BOOKED", "Booked"
        CONFIRMED = "CONFIRMED", "Confirmed"
        CHECKED_IN = "CHECKED_IN", "Checked In"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    appointment_number = models.CharField(max_length=32, unique=True, editable=False, db_index=True)
    patient = models.ForeignKey(
        "patients.Patient",
        on_delete=models.PROTECT,
        related_name="appointments",
    )
    doctor = models.ForeignKey(
        "doctors.Doctor",
        on_delete=models.PROTECT,
        related_name="appointments",
    )
    department = models.ForeignKey(
        "doctors.Department",
        on_delete=models.PROTECT,
        related_name="appointments",
    )
    appointment_date = models.DateField(db_index=True)
    time_slot = models.TimeField(db_index=True)
    reason = models.TextField()
    notes = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.BOOKED,
        db_index=True,
    )
    checked_in_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_appointments",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-appointment_date", "time_slot"]
        constraints = [
            models.UniqueConstraint(
                fields=["doctor", "appointment_date", "time_slot"],
                condition=~Q(status="CANCELLED"),
                name="unique_active_doctor_slot",
            )
        ]
        indexes = [
            models.Index(fields=["appointment_date", "status"]),
            models.Index(fields=["doctor", "appointment_date"]),
        ]

    @classmethod
    def generate_number(cls) -> str:
        year = timezone.localdate().year
        prefix = f"APT-{year}-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(appointment_number__startswith=prefix)
                .order_by("-appointment_number")
                .first()
            )
            if last:
                try:
                    seq = int(last.appointment_number.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:04d}"

    def save(self, *args, **kwargs):
        if not self.department_id and self.doctor_id:
            self.department = self.doctor.department
        if not self.appointment_number:
            self.appointment_number = self.generate_number()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.appointment_number} - {self.patient.full_name} with {self.doctor.full_name}"

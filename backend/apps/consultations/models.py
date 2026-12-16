from django.db import models
from django.utils import timezone


class Consultation(models.Model):
    """Clinical consultation record linked to an OPD appointment."""

    patient = models.ForeignKey(
        "patients.Patient",
        on_delete=models.PROTECT,
        related_name="consultations",
    )
    doctor = models.ForeignKey(
        "doctors.Doctor",
        on_delete=models.PROTECT,
        related_name="consultations",
    )
    appointment = models.OneToOneField(
        "appointments.Appointment",
        on_delete=models.PROTECT,
        related_name="consultation",
    )
    visit_date = models.DateTimeField(default=timezone.now, db_index=True)
    symptoms = models.TextField()
    diagnosis = models.TextField()
    clinical_notes = models.TextField(blank=True)
    treatment_advice = models.TextField(blank=True)
    follow_up_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-visit_date"]

    def __str__(self) -> str:
        return f"Consultation #{self.id} - {self.patient.full_name} ({self.appointment.appointment_number})"


class Prescription(models.Model):
    """Prescription header tied to a consultation."""

    consultation = models.OneToOneField(
        Consultation,
        on_delete=models.CASCADE,
        related_name="prescription",
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Prescription for {self.consultation}"


class PrescriptionItem(models.Model):
    """Individual medicine line item inside a prescription."""

    prescription = models.ForeignKey(
        Prescription,
        on_delete=models.CASCADE,
        related_name="items",
    )
    medicine_name = models.CharField(max_length=150)
    dosage = models.CharField(max_length=100)
    frequency = models.CharField(max_length=100)
    duration = models.CharField(max_length=100)
    instructions = models.TextField(blank=True)

    class Meta:
        ordering = ["id"]

    def __str__(self) -> str:
        return f"{self.medicine_name} ({self.dosage})"

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Custom system user supporting HIMS role-based access control."""

    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Administrator"
        RECEPTION = "RECEPTION", "Receptionist"
        DOCTOR = "DOCTOR", "Doctor"
        NURSE = "NURSE", "Nurse"
        BILLING = "BILLING", "Billing Staff"
        LAB = "LAB", "Lab Technician"

    full_name = models.CharField(max_length=150, blank=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.RECEPTION,
        db_index=True,
    )
    phone = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["role", "is_active"]),
        ]

    def save(self, *args, **kwargs):
        if not self.full_name:
            combined = f"{self.first_name} {self.last_name}".strip()
            self.full_name = combined or self.username
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.full_name or self.username} ({self.role})"


class AuditLog(models.Model):
    """Audit trail for sensitive clinical, financial, and administrative actions."""

    user = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=100, db_index=True)
    entity_type = models.CharField(max_length=100, db_index=True)
    entity_id = models.CharField(max_length=64, blank=True)
    description = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["entity_type", "entity_id"]),
        ]

    def __str__(self) -> str:
        return f"[{self.created_at:%Y-%m-%d %H:%M}] {self.action} - {self.entity_type}:{self.entity_id}"

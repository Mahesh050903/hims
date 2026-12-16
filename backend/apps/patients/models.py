from datetime import date
from django.db import models, transaction
from django.utils import timezone


class Patient(models.Model):
    """Core patient demographic record with unique auto-generated UHID."""

    class Gender(models.TextChoices):
        MALE = "MALE", "Male"
        FEMALE = "FEMALE", "Female"
        OTHER = "OTHER", "Other"

    class BloodGroup(models.TextChoices):
        A_POS = "A+", "A+"
        A_NEG = "A-", "A-"
        B_POS = "B+", "B+"
        B_NEG = "B-", "B-"
        AB_POS = "AB+", "AB+"
        AB_NEG = "AB-", "AB-"
        O_POS = "O+", "O+"
        O_NEG = "O-", "O-"

    uhid = models.CharField(max_length=32, unique=True, editable=False, db_index=True)
    full_name = models.CharField(max_length=150, db_index=True)
    date_of_birth = models.DateField(null=True, blank=True)
    age = models.PositiveIntegerField(null=True, blank=True)
    gender = models.CharField(max_length=10, choices=Gender.choices, db_index=True)
    phone = models.CharField(max_length=20, db_index=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    blood_group = models.CharField(max_length=5, choices=BloodGroup.choices, blank=True)
    emergency_contact_name = models.CharField(max_length=150, blank=True)
    emergency_contact_phone = models.CharField(max_length=20, blank=True)
    registration_date = models.DateField(default=timezone.localdate, db_index=True)
    created_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="registered_patients",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["full_name", "phone"]),
            models.Index(fields=["registration_date"]),
        ]

    @property
    def computed_age(self):
        if self.date_of_birth:
            today = date.today()
            return (
                today.year
                - self.date_of_birth.year
                - ((today.month, today.day) < (self.date_of_birth.month, self.date_of_birth.day))
            )
        return self.age

    @classmethod
    def generate_uhid(cls) -> str:
        year = timezone.localdate().year
        prefix = f"UHID-{year}-"
        with transaction.atomic():
            last = (
                cls.objects.select_for_update()
                .filter(uhid__startswith=prefix)
                .order_by("-uhid")
                .first()
            )
            if last:
                try:
                    seq = int(last.uhid.split("-")[-1]) + 1
                except ValueError:
                    seq = cls.objects.count() + 1
            else:
                seq = 1
            return f"{prefix}{seq:04d}"

    def save(self, *args, **kwargs):
        if self.date_of_birth:
            self.age = self.computed_age
        if not self.uhid:
            self.uhid = self.generate_uhid()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.uhid} - {self.full_name}"

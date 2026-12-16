from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from apps.appointments.models import Appointment
from apps.doctors.services import is_slot_within_doctor_availability


class AppointmentSerializer(serializers.ModelSerializer):
    """Appointment serializer enforcing slot availability and duplicate booking prevention."""

    patient_name = serializers.CharField(source="patient.full_name", read_only=True)
    patient_uhid = serializers.CharField(source="patient.uhid", read_only=True)
    doctor_name = serializers.CharField(source="doctor.full_name", read_only=True)
    doctor_specialization = serializers.CharField(source="doctor.specialization", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    has_consultation = serializers.SerializerMethodField()

    class Meta:
        model = Appointment
        fields = [
            "id",
            "appointment_number",
            "patient",
            "patient_name",
            "patient_uhid",
            "doctor",
            "doctor_name",
            "doctor_specialization",
            "department",
            "department_name",
            "appointment_date",
            "time_slot",
            "reason",
            "notes",
            "status",
            "checked_in_at",
            "completed_at",
            "has_consultation",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "appointment_number",
            "checked_in_at",
            "completed_at",
            "created_at",
            "updated_at",
        ]

    def get_has_consultation(self, obj):
        return hasattr(obj, "consultation")

    def validate(self, attrs):
        doctor = attrs.get("doctor", getattr(self.instance, "doctor", None))
        department = attrs.get("department", getattr(self.instance, "department", None))
        appt_date = attrs.get("appointment_date", getattr(self.instance, "appointment_date", None))
        time_slot = attrs.get("time_slot", getattr(self.instance, "time_slot", None))
        status_val = attrs.get("status", getattr(self.instance, "status", Appointment.Status.BOOKED))

        if doctor and not doctor.is_active:
            raise serializers.ValidationError({"doctor": "Selected doctor is currently inactive."})

        if doctor and department and doctor.department_id != department.id:
            raise serializers.ValidationError(
                {"department": "Selected department does not match the chosen doctor's department."}
            )

        if not self.instance and appt_date and appt_date < timezone.localdate():
            raise serializers.ValidationError(
                {"appointment_date": "Appointment date cannot be in the past."}
            )

        # Skip slot checks only when cancelling an existing appointment
        if status_val != Appointment.Status.CANCELLED and doctor and appt_date and time_slot:
            if not is_slot_within_doctor_availability(doctor, appt_date, time_slot):
                raise serializers.ValidationError(
                    {
                        "time_slot": (
                            f"Time slot {time_slot.strftime('%H:%M')} is outside Dr. {doctor.full_name}'s "
                            f"available schedule on {appt_date.strftime('%A')}."
                        )
                    }
                )

            conflict_qs = Appointment.objects.filter(
                doctor=doctor,
                appointment_date=appt_date,
                time_slot=time_slot,
            ).exclude(status=Appointment.Status.CANCELLED)

            if self.instance:
                conflict_qs = conflict_qs.exclude(pk=self.instance.pk)

            if conflict_qs.exists():
                raise serializers.ValidationError(
                    {
                        "time_slot": (
                            f"Dr. {doctor.full_name} already has an appointment booked at "
                            f"{time_slot.strftime('%H:%M')} on {appt_date}."
                        )
                    }
                )

        return attrs

    def create(self, validated_data):
        if not validated_data.get("department") and validated_data.get("doctor"):
            validated_data["department"] = validated_data["doctor"].department
        with transaction.atomic():
            return super().create(validated_data)

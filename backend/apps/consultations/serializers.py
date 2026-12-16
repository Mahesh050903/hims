from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from apps.appointments.models import Appointment
from apps.consultations.models import Consultation, Prescription, PrescriptionItem


class PrescriptionItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PrescriptionItem
        fields = [
            "id",
            "medicine_name",
            "dosage",
            "frequency",
            "duration",
            "instructions",
        ]
        read_only_fields = ["id"]


class PrescriptionSerializer(serializers.ModelSerializer):
    items = PrescriptionItemSerializer(many=True, read_only=True)

    class Meta:
        model = Prescription
        fields = ["id", "notes", "items", "created_at", "updated_at"]


class ConsultationSerializer(serializers.ModelSerializer):
    """Consultation serializer supporting nested prescription items and appointment completion."""

    patient_name = serializers.CharField(source="patient.full_name", read_only=True)
    patient_uhid = serializers.CharField(source="patient.uhid", read_only=True)
    doctor_name = serializers.CharField(source="doctor.full_name", read_only=True)
    appointment_number = serializers.CharField(source="appointment.appointment_number", read_only=True)
    appointment_status = serializers.CharField(source="appointment.status", read_only=True)
    prescription = PrescriptionSerializer(read_only=True)
    prescription_items = PrescriptionItemSerializer(many=True, write_only=True, required=False)
    prescription_notes = serializers.CharField(write_only=True, required=False, allow_blank=True)
    mark_completed = serializers.BooleanField(write_only=True, required=False, default=True)

    class Meta:
        model = Consultation
        fields = [
            "id",
            "patient",
            "patient_name",
            "patient_uhid",
            "doctor",
            "doctor_name",
            "appointment",
            "appointment_number",
            "appointment_status",
            "visit_date",
            "symptoms",
            "diagnosis",
            "clinical_notes",
            "treatment_advice",
            "follow_up_date",
            "prescription",
            "prescription_items",
            "prescription_notes",
            "mark_completed",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        extra_kwargs = {
            "patient": {"required": False},
            "doctor": {"required": False},
        }

    def validate(self, attrs):
        appointment = attrs.get("appointment", getattr(self.instance, "appointment", None))
        if not appointment:
            raise serializers.ValidationError({"appointment": "Appointment is required."})

        if appointment.status == Appointment.Status.CANCELLED:
            raise serializers.ValidationError(
                {"appointment": "Cannot create consultation for a cancelled appointment."}
            )

        if not self.instance and hasattr(appointment, "consultation"):
            raise serializers.ValidationError(
                {"appointment": "A consultation already exists for this appointment."}
            )

        if "patient" in attrs and attrs["patient"].id != appointment.patient_id:
            raise serializers.ValidationError({"patient": "Patient does not match the appointment."})
        if "doctor" in attrs and attrs["doctor"].id != appointment.doctor_id:
            raise serializers.ValidationError({"doctor": "Doctor does not match the appointment."})

        attrs["patient"] = appointment.patient
        attrs["doctor"] = appointment.doctor
        return attrs

    def create(self, validated_data):
        items_data = validated_data.pop("prescription_items", [])
        prescription_notes = validated_data.pop("prescription_notes", "")
        mark_completed = validated_data.pop("mark_completed", True)

        with transaction.atomic():
            consultation = Consultation.objects.create(**validated_data)
            prescription = Prescription.objects.create(
                consultation=consultation,
                notes=prescription_notes,
            )
            for item in items_data:
                PrescriptionItem.objects.create(prescription=prescription, **item)

            if mark_completed:
                appt = consultation.appointment
                appt.status = Appointment.Status.COMPLETED
                appt.completed_at = timezone.now()
                appt.save(update_fields=["status", "completed_at", "updated_at"])

        return consultation

    def update(self, instance, validated_data):
        items_data = validated_data.pop("prescription_items", None)
        prescription_notes = validated_data.pop("prescription_notes", None)
        mark_completed = validated_data.pop("mark_completed", False)

        with transaction.atomic():
            for attr, val in validated_data.items():
                setattr(instance, attr, val)
            instance.save()

            if items_data is not None or prescription_notes is not None:
                prescription, _ = Prescription.objects.get_or_create(consultation=instance)
                if prescription_notes is not None:
                    prescription.notes = prescription_notes
                    prescription.save(update_fields=["notes", "updated_at"])
                if items_data is not None:
                    prescription.items.all().delete()
                    for item in items_data:
                        PrescriptionItem.objects.create(prescription=prescription, **item)

            if mark_completed and instance.appointment.status != Appointment.Status.COMPLETED:
                appt = instance.appointment
                appt.status = Appointment.Status.COMPLETED
                appt.completed_at = timezone.now()
                appt.save(update_fields=["status", "completed_at", "updated_at"])

        return instance

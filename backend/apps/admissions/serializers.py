from rest_framework import serializers
from apps.admissions.models import Admission


class AdmissionSerializer(serializers.ModelSerializer):
    """Serializer for IPD admissions including current allocated bed summary."""

    patient_name = serializers.CharField(source="patient.full_name", read_only=True)
    patient_uhid = serializers.CharField(source="patient.uhid", read_only=True)
    doctor_name = serializers.CharField(source="attending_doctor.full_name", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    current_bed = serializers.SerializerMethodField()

    class Meta:
        model = Admission
        fields = [
            "id",
            "admission_number",
            "patient",
            "patient_name",
            "patient_uhid",
            "attending_doctor",
            "doctor_name",
            "department",
            "department_name",
            "admission_date",
            "reason",
            "notes",
            "nursing_notes",
            "status",
            "current_bed",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "admission_number", "created_at", "updated_at"]
        extra_kwargs = {
            "department": {"required": False},
        }

    def get_current_bed(self, obj):
        active_alloc = obj.bed_allocations.filter(is_active=True).select_related("bed__ward").first()
        if not active_alloc:
            return None
        bed = active_alloc.bed
        return {
            "allocation_id": active_alloc.id,
            "bed_id": bed.id,
            "bed_number": bed.bed_number,
            "room_number": bed.room_number,
            "ward_id": bed.ward_id,
            "ward_name": bed.ward.name,
            "daily_charge": bed.daily_charge,
            "allocated_at": active_alloc.allocated_at,
        }

    def validate(self, attrs):
        patient = attrs.get("patient", getattr(self.instance, "patient", None))
        doctor = attrs.get("attending_doctor", getattr(self.instance, "attending_doctor", None))
        department = attrs.get("department", getattr(self.instance, "department", None))
        status_val = attrs.get("status", getattr(self.instance, "status", Admission.Status.ADMITTED))

        if doctor and not doctor.is_active:
            raise serializers.ValidationError({"attending_doctor": "Selected attending doctor is inactive."})

        if doctor and department and doctor.department_id != department.id:
            raise serializers.ValidationError(
                {"department": "Department must match the attending doctor's department."}
            )

        if not self.instance and status_val == Admission.Status.ADMITTED and patient:
            if Admission.objects.filter(patient=patient, status=Admission.Status.ADMITTED).exists():
                raise serializers.ValidationError(
                    {"patient": f"Patient {patient.full_name} already has an active IPD admission."}
                )

        return attrs

    def create(self, validated_data):
        if not validated_data.get("department") and validated_data.get("attending_doctor"):
            validated_data["department"] = validated_data["attending_doctor"].department
        return super().create(validated_data)


class NursingNotesSerializer(serializers.Serializer):
    nursing_notes = serializers.CharField(allow_blank=True)

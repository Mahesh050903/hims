from rest_framework import serializers
from apps.lab.models import LabTestOrder


class LabTestOrderSerializer(serializers.ModelSerializer):
    patient_name = serializers.CharField(source="patient.full_name", read_only=True)
    patient_uhid = serializers.CharField(source="patient.uhid", read_only=True)
    doctor_name = serializers.CharField(source="doctor.full_name", read_only=True)
    updated_by_name = serializers.CharField(source="updated_by.full_name", read_only=True, default="")

    class Meta:
        model = LabTestOrder
        fields = [
            "id",
            "order_number",
            "patient",
            "patient_name",
            "patient_uhid",
            "doctor",
            "doctor_name",
            "consultation",
            "admission",
            "test_name",
            "test_category",
            "priority",
            "status",
            "result_summary",
            "result_notes",
            "ordered_at",
            "completed_at",
            "updated_by",
            "updated_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "order_number",
            "ordered_at",
            "completed_at",
            "updated_by",
            "created_at",
            "updated_at",
        ]

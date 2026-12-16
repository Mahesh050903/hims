from rest_framework import serializers
from apps.discharges.models import Discharge


class DischargeSerializer(serializers.ModelSerializer):
    patient_name = serializers.CharField(source="patient.full_name", read_only=True)
    patient_uhid = serializers.CharField(source="patient.uhid", read_only=True)
    admission_number = serializers.CharField(source="admission.admission_number", read_only=True)
    discharged_by_name = serializers.CharField(source="discharged_by.full_name", read_only=True, default="")
    admin_override = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = Discharge
        fields = [
            "id",
            "discharge_number",
            "patient",
            "patient_name",
            "patient_uhid",
            "admission",
            "admission_number",
            "discharge_date",
            "final_diagnosis",
            "discharge_summary",
            "medication_advice",
            "follow_up_instructions",
            "discharge_status",
            "override_reason",
            "admin_override",
            "discharged_by",
            "discharged_by_name",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "discharge_number",
            "patient",
            "discharge_status",
            "discharged_by",
            "created_at",
        ]

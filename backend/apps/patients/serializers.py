from rest_framework import serializers
from apps.patients.models import Patient


class PatientSerializer(serializers.ModelSerializer):
    """Patient serializer with DOB/age validation and auto-generated UHID."""

    computed_age = serializers.IntegerField(read_only=True)

    class Meta:
        model = Patient
        fields = [
            "id",
            "uhid",
            "full_name",
            "date_of_birth",
            "age",
            "computed_age",
            "gender",
            "phone",
            "email",
            "address",
            "blood_group",
            "emergency_contact_name",
            "emergency_contact_phone",
            "registration_date",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "uhid", "computed_age", "created_at", "updated_at"]

    def validate(self, attrs):
        dob = attrs.get("date_of_birth", getattr(self.instance, "date_of_birth", None))
        age = attrs.get("age", getattr(self.instance, "age", None))
        if not dob and age is None:
            raise serializers.ValidationError(
                "Please provide either date_of_birth or age for the patient."
            )
        if age is not None and (age < 0 or age > 130):
            raise serializers.ValidationError({"age": "Age must be between 0 and 130."})
        return attrs

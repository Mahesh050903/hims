from rest_framework import serializers
from apps.doctors.models import Department, Doctor, DoctorAvailability


class DepartmentSerializer(serializers.ModelSerializer):
    doctor_count = serializers.IntegerField(source="doctors.count", read_only=True)

    class Meta:
        model = Department
        fields = [
            "id",
            "name",
            "code",
            "description",
            "is_active",
            "doctor_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "doctor_count", "created_at", "updated_at"]


class DoctorAvailabilitySerializer(serializers.ModelSerializer):
    day_name = serializers.CharField(source="get_day_of_week_display", read_only=True)

    class Meta:
        model = DoctorAvailability
        fields = [
            "id",
            "doctor",
            "day_of_week",
            "day_name",
            "start_time",
            "end_time",
            "slot_duration_minutes",
            "is_active",
        ]
        read_only_fields = ["id", "doctor", "day_name"]

    def validate(self, attrs):
        start_time = attrs.get("start_time")
        end_time = attrs.get("end_time")
        if start_time and end_time and start_time >= end_time:
            raise serializers.ValidationError("end_time must be after start_time.")
        return attrs


class DoctorSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    availabilities = DoctorAvailabilitySerializer(many=True, read_only=True)
    available_days = serializers.SerializerMethodField()

    class Meta:
        model = Doctor
        fields = [
            "id",
            "doctor_id",
            "user",
            "full_name",
            "email",
            "phone",
            "department",
            "department_name",
            "specialization",
            "qualification",
            "experience_years",
            "consultation_fee",
            "is_active",
            "availabilities",
            "available_days",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "doctor_id", "created_at", "updated_at"]

    def get_available_days(self, obj):
        return sorted(
            {
                av.get_day_of_week_display()
                for av in obj.availabilities.all()
                if av.is_active
            },
            key=lambda d: [
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday",
            ].index(d),
        )

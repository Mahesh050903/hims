from rest_framework import serializers
from apps.beds.models import Bed, BedAllocation, Ward


class WardSerializer(serializers.ModelSerializer):
    total_beds = serializers.IntegerField(source="beds.count", read_only=True)
    available_beds = serializers.SerializerMethodField()
    occupied_beds = serializers.SerializerMethodField()

    class Meta:
        model = Ward
        fields = [
            "id",
            "ward_code",
            "name",
            "ward_type",
            "floor",
            "description",
            "is_active",
            "total_beds",
            "available_beds",
            "occupied_beds",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "ward_code", "created_at", "updated_at"]

    def get_available_beds(self, obj):
        return obj.beds.filter(status=Bed.Status.AVAILABLE).count()

    def get_occupied_beds(self, obj):
        return obj.beds.filter(status=Bed.Status.OCCUPIED).count()


class BedSerializer(serializers.ModelSerializer):
    ward_name = serializers.CharField(source="ward.name", read_only=True)
    ward_type = serializers.CharField(source="ward.ward_type", read_only=True)
    floor = serializers.CharField(source="ward.floor", read_only=True)
    current_occupant = serializers.SerializerMethodField()

    class Meta:
        model = Bed
        fields = [
            "id",
            "bed_code",
            "bed_number",
            "ward",
            "ward_name",
            "ward_type",
            "floor",
            "room_number",
            "bed_type",
            "daily_charge",
            "status",
            "current_occupant",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "bed_code", "created_at", "updated_at"]

    def get_current_occupant(self, obj):
        alloc = obj.allocations.filter(is_active=True).select_related("admission__patient").first()
        if not alloc:
            return None
        return {
            "allocation_id": alloc.id,
            "admission_id": alloc.admission_id,
            "admission_number": alloc.admission.admission_number,
            "patient_id": alloc.admission.patient_id,
            "patient_name": alloc.admission.patient.full_name,
            "patient_uhid": alloc.admission.patient.uhid,
            "allocated_at": alloc.allocated_at,
        }


class BedAllocationSerializer(serializers.ModelSerializer):
    bed_number = serializers.CharField(source="bed.bed_number", read_only=True)
    ward_name = serializers.CharField(source="bed.ward.name", read_only=True)
    admission_number = serializers.CharField(source="admission.admission_number", read_only=True)
    patient_name = serializers.CharField(source="admission.patient.full_name", read_only=True)

    class Meta:
        model = BedAllocation
        fields = [
            "id",
            "admission",
            "admission_number",
            "patient_name",
            "bed",
            "bed_number",
            "ward_name",
            "allocated_at",
            "released_at",
            "is_active",
            "notes",
        ]


class AllocateBedInputSerializer(serializers.Serializer):
    admission_id = serializers.IntegerField()
    bed_id = serializers.IntegerField()
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class ReleaseBedInputSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[Bed.Status.AVAILABLE, Bed.Status.CLEANING, Bed.Status.MAINTENANCE],
        required=False,
        default=Bed.Status.AVAILABLE,
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="")

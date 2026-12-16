from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.accounts.services import log_audit
from apps.admissions.models import Admission
from apps.admissions.serializers import AdmissionSerializer, NursingNotesSerializer


class AdmissionViewSet(viewsets.ModelViewSet):
    """IPD Admission management and nursing notes updates."""

    queryset = (
        Admission.objects.select_related("patient", "attending_doctor", "department")
        .prefetch_related("bed_allocations__bed__ward")
        .all()
    )
    serializer_class = AdmissionSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["status", "patient", "attending_doctor", "department"]
    search_fields = [
        "admission_number",
        "patient__full_name",
        "patient__uhid",
        "attending_doctor__full_name",
        "reason",
    ]
    ordering_fields = ["admission_date", "created_at"]

    action_roles = {
        "list": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "retrieve": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "create": (User.Role.RECEPTION, User.Role.DOCTOR),
        "update": (User.Role.DOCTOR,),
        "partial_update": (User.Role.DOCTOR,),
        "update_nursing_notes": (User.Role.NURSE, User.Role.DOCTOR),
    }

    def perform_create(self, serializer):
        admission = serializer.save(admitted_by=self.request.user)
        log_audit(
            user=self.request.user,
            action="ADMISSION_CREATED",
            entity_type="Admission",
            entity_id=admission.id,
            description=f"Admitted {admission.patient.full_name} ({admission.admission_number})",
            request=self.request,
        )

    @action(detail=True, methods=["patch", "post"], url_path="nursing-notes")
    def update_nursing_notes(self, request, pk=None):
        """Permits Nurses and Doctors to update clinical nursing notes on an admission."""
        admission = self.get_object()
        serializer = NursingNotesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        admission.nursing_notes = serializer.validated_data["nursing_notes"]
        admission.save(update_fields=["nursing_notes", "updated_at"])
        log_audit(
            user=request.user,
            action="NURSING_NOTES_UPDATED",
            entity_type="Admission",
            entity_id=admission.id,
            description=f"Updated nursing notes for {admission.admission_number}",
            request=request,
        )
        return Response(AdmissionSerializer(admission).data)

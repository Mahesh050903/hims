from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.accounts.services import log_audit
from apps.appointments.models import Appointment
from apps.consultations.models import Consultation
from apps.consultations.serializers import ConsultationSerializer


class ConsultationViewSet(viewsets.ModelViewSet):
    """Clinical consultations and digital prescriptions."""

    queryset = (
        Consultation.objects.select_related("patient", "doctor", "appointment")
        .prefetch_related("prescription__items")
        .all()
    )
    serializer_class = ConsultationSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["patient", "doctor", "appointment"]
    search_fields = [
        "patient__full_name",
        "patient__uhid",
        "doctor__full_name",
        "diagnosis",
        "symptoms",
    ]
    ordering_fields = ["visit_date", "created_at"]

    action_roles = {
        "list": (User.Role.DOCTOR, User.Role.NURSE, User.Role.RECEPTION, User.Role.BILLING),
        "retrieve": (User.Role.DOCTOR, User.Role.NURSE, User.Role.RECEPTION, User.Role.BILLING),
        "create": (User.Role.DOCTOR,),
        "update": (User.Role.DOCTOR,),
        "partial_update": (User.Role.DOCTOR,),
    }

    def perform_create(self, serializer):
        if self.request.user.role == User.Role.DOCTOR:
            doc = getattr(self.request.user, "doctor_profile", None)
            appt_id = self.request.data.get("appointment")
            if appt_id:
                appt = Appointment.objects.filter(pk=appt_id).first()
                if appt and (not doc or appt.doctor_id != doc.id):
                    raise PermissionDenied("Doctors can only record consultations for their own appointments.")
        consultation = serializer.save()
        log_audit(
            user=self.request.user,
            action="CONSULTATION_CREATED",
            entity_type="Consultation",
            entity_id=consultation.id,
            description=f"Recorded consultation for {consultation.patient.full_name} ({consultation.appointment.appointment_number})",
            request=self.request,
        )

    def perform_update(self, serializer):
        if self.request.user.role == User.Role.DOCTOR:
            doc = getattr(self.request.user, "doctor_profile", None)
            instance = self.get_object()
            if not doc or instance.doctor_id != doc.id:
                raise PermissionDenied("Doctors can only update their own consultations.")
        consultation = serializer.save()
        log_audit(
            user=self.request.user,
            action="CONSULTATION_UPDATED",
            entity_type="Consultation",
            entity_id=consultation.id,
            description=f"Updated consultation #{consultation.id}",
            request=self.request,
        )

from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.accounts.services import log_audit
from apps.appointments.models import Appointment
from apps.appointments.serializers import AppointmentSerializer


class AppointmentViewSet(viewsets.ModelViewSet):
    """OPD Appointment booking and lifecycle transitions."""

    queryset = (
        Appointment.objects.select_related("patient", "doctor", "department", "consultation")
        .all()
    )
    serializer_class = AppointmentSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["status", "doctor", "patient", "department", "appointment_date"]
    search_fields = [
        "appointment_number",
        "patient__full_name",
        "patient__uhid",
        "doctor__full_name",
        "reason",
    ]
    ordering_fields = ["appointment_date", "time_slot", "created_at"]

    action_roles = {
        "list": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "retrieve": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "create": (User.Role.RECEPTION,),
        "update": (User.Role.RECEPTION,),
        "partial_update": (User.Role.RECEPTION,),
        "confirm": (User.Role.RECEPTION,),
        "check_in": (User.Role.RECEPTION,),
        "cancel": (User.Role.RECEPTION,),
        "complete": (User.Role.DOCTOR,),
    }

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        mine = self.request.query_params.get("mine")
        if mine == "true" and user.role == User.Role.DOCTOR and hasattr(user, "doctor_profile"):
            qs = qs.filter(doctor=user.doctor_profile)
        return qs

    def perform_create(self, serializer):
        appt = serializer.save(created_by=self.request.user)
        log_audit(
            user=self.request.user,
            action="APPOINTMENT_BOOKED",
            entity_type="Appointment",
            entity_id=appt.id,
            description=f"Booked {appt.appointment_number} for {appt.patient.full_name} with {appt.doctor.full_name}",
            request=self.request,
        )

    @action(detail=True, methods=["post"], url_path="confirm")
    def confirm(self, request, pk=None):
        appt = self.get_object()
        if appt.status == Appointment.Status.CANCELLED:
            return Response(
                {"detail": "Cannot confirm a cancelled appointment."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        appt.status = Appointment.Status.CONFIRMED
        appt.save(update_fields=["status", "updated_at"])
        return Response(AppointmentSerializer(appt).data)

    @action(detail=True, methods=["post"], url_path="check-in")
    def check_in(self, request, pk=None):
        appt = self.get_object()
        if appt.status in (Appointment.Status.CANCELLED, Appointment.Status.COMPLETED):
            return Response(
                {"detail": f"Cannot check in an appointment with status {appt.status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        appt.status = Appointment.Status.CHECKED_IN
        appt.checked_in_at = timezone.now()
        appt.save(update_fields=["status", "checked_in_at", "updated_at"])
        log_audit(
            user=request.user,
            action="APPOINTMENT_CHECKED_IN",
            entity_type="Appointment",
            entity_id=appt.id,
            description=f"Checked in patient for {appt.appointment_number}",
            request=request,
        )
        return Response(AppointmentSerializer(appt).data)

    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        appt = self.get_object()
        if request.user.role == User.Role.DOCTOR:
            doc = getattr(request.user, "doctor_profile", None)
            if not doc or appt.doctor_id != doc.id:
                return Response(
                    {"detail": "Doctors may only complete appointments assigned to them."},
                    status=status.HTTP_403_FORBIDDEN,
                )
        if appt.status == Appointment.Status.CANCELLED:
            return Response(
                {"detail": "Cannot complete a cancelled appointment."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        appt.status = Appointment.Status.COMPLETED
        appt.completed_at = timezone.now()
        appt.save(update_fields=["status", "completed_at", "updated_at"])
        log_audit(
            user=request.user,
            action="APPOINTMENT_COMPLETED",
            entity_type="Appointment",
            entity_id=appt.id,
            description=f"Completed appointment {appt.appointment_number}",
            request=request,
        )
        return Response(AppointmentSerializer(appt).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        appt = self.get_object()
        if appt.status == Appointment.Status.COMPLETED:
            return Response(
                {"detail": "Cannot cancel a completed appointment."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        appt.status = Appointment.Status.CANCELLED
        appt.save(update_fields=["status", "updated_at"])
        log_audit(
            user=request.user,
            action="APPOINTMENT_CANCELLED",
            entity_type="Appointment",
            entity_id=appt.id,
            description=f"Cancelled appointment {appt.appointment_number}",
            request=request,
        )
        return Response(AppointmentSerializer(appt).data)

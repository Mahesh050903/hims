from datetime import datetime
from django.db import transaction
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.accounts.services import log_audit
from apps.doctors.models import Department, Doctor, DoctorAvailability
from apps.doctors.serializers import (
    DepartmentSerializer,
    DoctorAvailabilitySerializer,
    DoctorSerializer,
)
from apps.doctors.services import generate_slots_for_date


class DepartmentViewSet(viewsets.ModelViewSet):
    """Hospital department CRUD."""

    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["is_active"]
    search_fields = ["name", "code"]

    action_roles = {
        "list": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING, User.Role.LAB),
        "retrieve": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING, User.Role.LAB),
    }


class DoctorViewSet(viewsets.ModelViewSet):
    """Doctor directory, activation toggle, and availability management."""

    queryset = Doctor.objects.select_related("department", "user").prefetch_related("availabilities").all()
    serializer_class = DoctorSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["department", "is_active", "specialization"]
    search_fields = ["doctor_id", "full_name", "email", "phone", "specialization", "department__name"]
    ordering_fields = ["full_name", "experience_years", "consultation_fee", "created_at"]

    action_roles = {
        "list": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING, User.Role.LAB),
        "retrieve": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING, User.Role.LAB),
        "availability": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
    }

    def perform_create(self, serializer):
        doctor = serializer.save()
        log_audit(
            user=self.request.user,
            action="DOCTOR_CREATED",
            entity_type="Doctor",
            entity_id=doctor.id,
            description=f"Created doctor {doctor.doctor_id} ({doctor.full_name})",
            request=self.request,
        )

    def perform_update(self, serializer):
        doctor = serializer.save()
        log_audit(
            user=self.request.user,
            action="DOCTOR_UPDATED",
            entity_type="Doctor",
            entity_id=doctor.id,
            description=f"Updated doctor {doctor.doctor_id} ({doctor.full_name})",
            request=self.request,
        )

    @action(detail=True, methods=["post"], url_path="toggle-active")
    def toggle_active(self, request, pk=None):
        doctor = self.get_object()
        doctor.is_active = not doctor.is_active
        doctor.save(update_fields=["is_active", "updated_at"])
        log_audit(
            user=request.user,
            action="DOCTOR_STATUS_TOGGLED",
            entity_type="Doctor",
            entity_id=doctor.id,
            description=f"Set doctor {doctor.full_name} active={doctor.is_active}",
            request=request,
        )
        return Response(DoctorSerializer(doctor).data)

    @action(detail=True, methods=["get", "post", "put"], url_path="availability")
    def availability(self, request, pk=None):
        doctor = self.get_object()

        if request.method == "GET":
            availabilities = doctor.availabilities.all()
            date_param = request.query_params.get("date")
            slots = None
            if date_param:
                try:
                    target_date = datetime.strptime(date_param, "%Y-%m-%d").date()
                except ValueError:
                    return Response(
                        {"detail": "Invalid date format. Use YYYY-MM-DD."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                slots = generate_slots_for_date(doctor, target_date)

            return Response(
                {
                    "doctor_id": doctor.id,
                    "doctor_code": doctor.doctor_id,
                    "doctor_name": doctor.full_name,
                    "is_active": doctor.is_active,
                    "availabilities": DoctorAvailabilitySerializer(availabilities, many=True).data,
                    "slots": slots,
                }
            )

        # POST or PUT requires Admin (enforced unless Doctor updates own? Keep Admin-only for POST/PUT)
        if request.user.role != User.Role.ADMIN and not request.user.is_superuser:
            return Response(
                {"detail": "Only administrators can modify doctor availability schedules."},
                status=status.HTTP_403_FORBIDDEN,
            )

        items = request.data if isinstance(request.data, list) else request.data.get("availabilities", [request.data])
        serializer = DoctorAvailabilitySerializer(data=items, many=True)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            if request.method == "PUT":
                doctor.availabilities.all().delete()
            created = []
            for item in serializer.validated_data:
                obj, _ = DoctorAvailability.objects.update_or_create(
                    doctor=doctor,
                    day_of_week=item["day_of_week"],
                    start_time=item["start_time"],
                    defaults={
                        "end_time": item["end_time"],
                        "slot_duration_minutes": item.get("slot_duration_minutes", 30),
                        "is_active": item.get("is_active", True),
                    },
                )
                created.append(obj)

        return Response(
            DoctorAvailabilitySerializer(doctor.availabilities.all(), many=True).data,
            status=status.HTTP_200_OK if request.method == "PUT" else status.HTTP_201_CREATED,
        )

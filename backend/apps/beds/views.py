from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.beds.models import Bed, Ward
from apps.beds.serializers import (
    AllocateBedInputSerializer,
    BedAllocationSerializer,
    BedSerializer,
    ReleaseBedInputSerializer,
    WardSerializer,
)
from apps.beds.services import allocate_bed_atomic, release_bed_atomic


class WardViewSet(viewsets.ModelViewSet):
    """Hospital ward management."""

    queryset = Ward.objects.prefetch_related("beds").all()
    serializer_class = WardSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["ward_type", "is_active"]
    search_fields = ["ward_code", "name", "floor"]

    action_roles = {
        "list": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "retrieve": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
    }


class BedViewSet(viewsets.ModelViewSet):
    """Hospital bed grid, allocation, and release endpoints."""

    queryset = Bed.objects.select_related("ward").prefetch_related("allocations__admission__patient").all()
    serializer_class = BedSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["ward", "status", "bed_type"]
    search_fields = ["bed_code", "bed_number", "room_number", "ward__name"]
    ordering_fields = ["bed_number", "daily_charge", "status"]

    action_roles = {
        "list": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "retrieve": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "allocate": (User.Role.NURSE, User.Role.RECEPTION, User.Role.DOCTOR),
        "release": (User.Role.NURSE, User.Role.DOCTOR),
    }

    @action(detail=False, methods=["post"], url_path="allocate")
    def allocate(self, request):
        serializer = AllocateBedInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        allocation = allocate_bed_atomic(
            admission_id=serializer.validated_data["admission_id"],
            bed_id=serializer.validated_data["bed_id"],
            user=request.user,
            notes=serializer.validated_data.get("notes", ""),
            request=request,
        )
        return Response(
            BedAllocationSerializer(allocation).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="release")
    def release(self, request, pk=None):
        serializer = ReleaseBedInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        bed = release_bed_atomic(
            bed_id=pk,
            user=request.user,
            target_status=serializer.validated_data.get("status", Bed.Status.AVAILABLE),
            notes=serializer.validated_data.get("notes", ""),
            request=request,
        )
        return Response(BedSerializer(bed).data, status=status.HTTP_200_OK)

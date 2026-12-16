from rest_framework import viewsets
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.accounts.services import log_audit
from apps.lab.models import LabTestOrder
from apps.lab.serializers import LabTestOrderSerializer


class LabTestOrderViewSet(viewsets.ModelViewSet):
    """Lab test order queue and result entry."""

    queryset = LabTestOrder.objects.select_related("patient", "doctor", "updated_by").all()
    serializer_class = LabTestOrderSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["status", "priority", "patient", "doctor", "test_category"]
    search_fields = ["order_number", "test_name", "patient__full_name", "patient__uhid"]
    ordering_fields = ["ordered_at", "priority", "status"]

    action_roles = {
        "list": (User.Role.LAB, User.Role.DOCTOR, User.Role.NURSE, User.Role.RECEPTION),
        "retrieve": (User.Role.LAB, User.Role.DOCTOR, User.Role.NURSE, User.Role.RECEPTION),
        "create": (User.Role.DOCTOR, User.Role.LAB),
        "update": (User.Role.LAB,),
        "partial_update": (User.Role.LAB,),
    }

    def perform_create(self, serializer):
        order = serializer.save(updated_by=self.request.user)
        log_audit(
            user=self.request.user,
            action="LAB_ORDER_CREATED",
            entity_type="LabTestOrder",
            entity_id=order.id,
            description=f"Ordered {order.test_name} ({order.order_number}) for {order.patient.full_name}",
            request=self.request,
        )

    def perform_update(self, serializer):
        order = serializer.save(updated_by=self.request.user)
        log_audit(
            user=self.request.user,
            action="LAB_ORDER_UPDATED",
            entity_type="LabTestOrder",
            entity_id=order.id,
            description=f"Updated lab order {order.order_number} -> {order.status}",
            request=self.request,
        )

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.accounts.services import log_audit
from apps.billing.models import Bill, BillItem, Payment
from apps.billing.serializers import BillItemSerializer, BillSerializer, PaymentSerializer
from apps.billing.services import recalculate_bill_totals, record_payment_atomic


class BillViewSet(viewsets.ModelViewSet):
    """Hospital billing and itemized charges endpoint."""

    queryset = (
        Bill.objects.select_related("patient", "admission", "appointment")
        .prefetch_related("items", "payments__received_by")
        .all()
    )
    serializer_class = BillSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["patient", "admission", "payment_status", "bill_date"]
    search_fields = ["bill_number", "patient__full_name", "patient__uhid", "admission__admission_number"]
    ordering_fields = ["bill_date", "grand_total", "outstanding_balance", "created_at"]

    action_roles = {
        "list": (User.Role.BILLING, User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE),
        "retrieve": (User.Role.BILLING, User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE),
        "create": (User.Role.BILLING,),
        "update": (User.Role.BILLING,),
        "partial_update": (User.Role.BILLING,),
        "add_item": (User.Role.BILLING,),
        "manage_item": (User.Role.BILLING,),
    }

    def perform_create(self, serializer):
        bill = serializer.save(created_by=self.request.user)
        log_audit(
            user=self.request.user,
            action="BILL_CREATED",
            entity_type="Bill",
            entity_id=bill.id,
            description=f"Generated bill {bill.bill_number} for {bill.patient.full_name} (total={bill.grand_total})",
            request=self.request,
        )

    @action(detail=True, methods=["post"], url_path="items")
    def add_item(self, request, pk=None):
        """Add an itemized charge to a bill and recalculate totals."""
        bill = self.get_object()
        serializer = BillItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        BillItem.objects.create(bill=bill, **serializer.validated_data)
        updated_bill = recalculate_bill_totals(bill)
        log_audit(
            user=request.user,
            action="BILL_ITEM_ADDED",
            entity_type="Bill",
            entity_id=bill.id,
            description=f"Added item '{serializer.validated_data['description']}' to {bill.bill_number}",
            request=request,
        )
        return Response(BillSerializer(updated_bill).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["patch", "delete"], url_path=r"items/(?P<item_id>\d+)")
    def manage_item(self, request, pk=None, item_id=None):
        """Edit or delete a permitted bill item and recalculate bill totals."""
        bill = self.get_object()
        try:
            item = bill.items.get(pk=item_id)
        except BillItem.DoesNotExist:
            return Response({"detail": "Bill item not found."}, status=status.HTTP_404_NOT_FOUND)

        if bill.payment_status == Bill.PaymentStatus.PAID and request.user.role != User.Role.ADMIN:
            return Response(
                {"detail": "Cannot modify items on a fully paid bill."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if request.method == "DELETE":
            item.delete()
        else:
            serializer = BillItemSerializer(item, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()

        updated_bill = recalculate_bill_totals(bill)
        return Response(BillSerializer(updated_bill).data, status=status.HTTP_200_OK)


class PaymentViewSet(viewsets.ModelViewSet):
    """Record and list payments against bills."""

    queryset = Payment.objects.select_related("bill__patient", "received_by").all()
    serializer_class = PaymentSerializer
    permission_classes = [RoleBasedPermission]
    http_method_names = ["get", "post", "head", "options"]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["bill", "payment_mode", "bill__patient"]
    search_fields = ["payment_number", "bill__bill_number", "bill__patient__full_name", "transaction_reference"]
    ordering_fields = ["payment_date", "amount"]

    action_roles = {
        "list": (User.Role.BILLING, User.Role.RECEPTION, User.Role.DOCTOR),
        "retrieve": (User.Role.BILLING, User.Role.RECEPTION, User.Role.DOCTOR),
        "create": (User.Role.BILLING,),
    }

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = record_payment_atomic(
            bill_id=serializer.validated_data["bill"].id,
            amount=serializer.validated_data["amount"],
            payment_mode=serializer.validated_data["payment_mode"],
            transaction_reference=serializer.validated_data.get("transaction_reference", ""),
            notes=serializer.validated_data.get("notes", ""),
            user=request.user,
            request=request,
        )
        return Response(PaymentSerializer(payment).data, status=status.HTTP_201_CREATED)

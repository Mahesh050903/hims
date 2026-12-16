from decimal import Decimal
from django.db import transaction
from rest_framework import serializers
from apps.billing.models import Bill, BillItem, Payment
from apps.billing.services import recalculate_bill_totals


class BillItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = BillItem
        fields = [
            "id",
            "bill",
            "category",
            "description",
            "quantity",
            "unit_price",
            "total_price",
            "created_at",
        ]
        read_only_fields = ["id", "bill", "total_price", "created_at"]

    def validate_quantity(self, value):
        if value < 1:
            raise serializers.ValidationError("Quantity must be at least 1.")
        return value

    def validate_unit_price(self, value):
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Unit price cannot be negative.")
        return value


class PaymentSerializer(serializers.ModelSerializer):
    bill_number = serializers.CharField(source="bill.bill_number", read_only=True)
    patient_name = serializers.CharField(source="bill.patient.full_name", read_only=True)
    received_by_name = serializers.CharField(source="received_by.full_name", read_only=True, default="")

    class Meta:
        model = Payment
        fields = [
            "id",
            "payment_number",
            "bill",
            "bill_number",
            "patient_name",
            "amount",
            "payment_mode",
            "transaction_reference",
            "payment_date",
            "notes",
            "received_by",
            "received_by_name",
            "created_at",
        ]
        read_only_fields = ["id", "payment_number", "received_by", "created_at"]


class BillSerializer(serializers.ModelSerializer):
    """Bill serializer supporting optional initial items on creation."""

    patient_name = serializers.CharField(source="patient.full_name", read_only=True)
    patient_uhid = serializers.CharField(source="patient.uhid", read_only=True)
    admission_number = serializers.CharField(source="admission.admission_number", read_only=True, default=None)
    items = BillItemSerializer(many=True, read_only=True)
    initial_items = BillItemSerializer(many=True, write_only=True, required=False)
    payments = PaymentSerializer(many=True, read_only=True)

    class Meta:
        model = Bill
        fields = [
            "id",
            "bill_number",
            "patient",
            "patient_name",
            "patient_uhid",
            "admission",
            "admission_number",
            "appointment",
            "bill_date",
            "subtotal",
            "discount",
            "tax",
            "grand_total",
            "total_paid",
            "outstanding_balance",
            "payment_status",
            "notes",
            "items",
            "initial_items",
            "payments",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "bill_number",
            "subtotal",
            "grand_total",
            "total_paid",
            "outstanding_balance",
            "payment_status",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        admission = attrs.get("admission", getattr(self.instance, "admission", None))
        patient = attrs.get("patient", getattr(self.instance, "patient", None))
        discount = attrs.get("discount", getattr(self.instance, "discount", Decimal("0.00")))
        tax = attrs.get("tax", getattr(self.instance, "tax", Decimal("0.00")))

        if admission and patient and admission.patient_id != patient.id:
            raise serializers.ValidationError({"admission": "Admission does not belong to the selected patient."})
        if discount < Decimal("0.00"):
            raise serializers.ValidationError({"discount": "Discount cannot be negative."})
        if tax < Decimal("0.00"):
            raise serializers.ValidationError({"tax": "Tax cannot be negative."})
        return attrs

    def create(self, validated_data):
        items_data = validated_data.pop("initial_items", [])
        with transaction.atomic():
            bill = Bill.objects.create(**validated_data)
            for item in items_data:
                BillItem.objects.create(bill=bill, **item)
            return recalculate_bill_totals(bill)

    def update(self, instance, validated_data):
        validated_data.pop("initial_items", None)
        with transaction.atomic():
            for attr, val in validated_data.items():
                setattr(instance, attr, val)
            instance.save()
            return recalculate_bill_totals(instance)

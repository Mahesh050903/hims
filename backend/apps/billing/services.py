from decimal import Decimal
from django.db import transaction
from django.db.models import Sum
from rest_framework.exceptions import ValidationError
from apps.accounts.services import log_audit
from apps.billing.models import Bill, BillItem, Payment


def recalculate_bill_totals(bill: Bill) -> Bill:
    """
    Recompute subtotal, grand_total, total_paid, outstanding_balance, and payment_status
    atomically using Decimal arithmetic.
    """
    with transaction.atomic():
        locked = Bill.objects.select_for_update().get(pk=bill.pk)
        items_sum = locked.items.aggregate(total=Sum("total_price"))["total"] or Decimal("0.00")
        payments_sum = locked.payments.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")

        subtotal = Decimal(items_sum).quantize(Decimal("0.01"))
        discount = Decimal(locked.discount).quantize(Decimal("0.01"))
        tax = Decimal(locked.tax).quantize(Decimal("0.01"))

        if discount > subtotal and subtotal > Decimal("0.00"):
            raise ValidationError({"discount": "Discount cannot exceed subtotal."})

        grand_total = (subtotal - discount + tax).quantize(Decimal("0.01"))
        if grand_total < Decimal("0.00"):
            grand_total = Decimal("0.00")

        total_paid = Decimal(payments_sum).quantize(Decimal("0.01"))
        outstanding = (grand_total - total_paid).quantize(Decimal("0.01"))
        if outstanding < Decimal("0.00"):
            outstanding = Decimal("0.00")

        has_items = locked.items.exists()
        if not has_items and grand_total == Decimal("0.00"):
            payment_status = Bill.PaymentStatus.UNPAID
        elif outstanding == Decimal("0.00") and (total_paid >= grand_total):
            payment_status = Bill.PaymentStatus.PAID
        elif total_paid > Decimal("0.00"):
            payment_status = Bill.PaymentStatus.PARTIALLY_PAID
        else:
            payment_status = Bill.PaymentStatus.UNPAID

        locked.subtotal = subtotal
        locked.grand_total = grand_total
        locked.total_paid = total_paid
        locked.outstanding_balance = outstanding
        locked.payment_status = payment_status
        locked.save(
            update_fields=[
                "subtotal",
                "grand_total",
                "total_paid",
                "outstanding_balance",
                "payment_status",
                "updated_at",
            ]
        )
        return locked


def record_payment_atomic(
    *,
    bill_id: int,
    amount: Decimal,
    payment_mode: str,
    transaction_reference: str = "",
    notes: str = "",
    user,
    request=None,
) -> Payment:
    """Atomically validate and record a payment against a bill, preventing overpayment."""
    amount = Decimal(amount).quantize(Decimal("0.01"))
    if amount <= Decimal("0.00"):
        raise ValidationError({"amount": "Payment amount must be greater than zero."})

    with transaction.atomic():
        try:
            bill = Bill.objects.select_for_update().get(pk=bill_id)
        except Bill.DoesNotExist:
            raise ValidationError({"bill": "Selected bill does not exist."})

        bill = recalculate_bill_totals(bill)

        if bill.outstanding_balance <= Decimal("0.00"):
            raise ValidationError({"bill": "This bill is already fully paid."})

        if amount > bill.outstanding_balance:
            raise ValidationError(
                {
                    "amount": (
                        f"Payment amount ({amount}) exceeds outstanding balance "
                        f"({bill.outstanding_balance}). Overpayment is not permitted."
                    )
                }
            )

        payment = Payment.objects.create(
            bill=bill,
            amount=amount,
            payment_mode=payment_mode,
            transaction_reference=transaction_reference,
            notes=notes,
            received_by=user,
        )
        recalculate_bill_totals(bill)

        log_audit(
            user=user,
            action="PAYMENT_RECORDED",
            entity_type="Payment",
            entity_id=payment.id,
            description=f"Recorded {payment.payment_mode} payment of {amount} on {bill.bill_number}",
            metadata={"bill_id": bill.id, "amount": str(amount), "mode": payment_mode},
            request=request,
        )
        return payment

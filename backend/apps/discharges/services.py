from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from apps.accounts.models import User
from apps.accounts.services import log_audit
from apps.admissions.models import Admission
from apps.beds.models import Bed, BedAllocation
from apps.billing.models import Bill
from apps.billing.services import recalculate_bill_totals
from apps.discharges.models import Discharge


def get_admission_billing_summary(admission: Admission) -> dict:
    """Compute exact billing totals and outstanding balance for an admission."""
    bills = list(Bill.objects.filter(admission=admission).prefetch_related("items", "payments"))
    total_amount = Decimal("0.00")
    total_paid = Decimal("0.00")
    outstanding_balance = Decimal("0.00")

    for bill in bills:
        updated = recalculate_bill_totals(bill)
        total_amount += updated.grand_total
        total_paid += updated.total_paid
        outstanding_balance += updated.outstanding_balance

    return {
        "bills": bills,
        "total_amount": total_amount.quantize(Decimal("0.01")),
        "total_paid": total_paid.quantize(Decimal("0.01")),
        "outstanding_balance": outstanding_balance.quantize(Decimal("0.01")),
    }


def process_discharge_atomic(
    *,
    admission_id: int,
    final_diagnosis: str,
    discharge_summary: str,
    medication_advice: str = "",
    follow_up_instructions: str = "",
    admin_override: bool = False,
    override_reason: str = "",
    user,
    request=None,
) -> Discharge:
    """
    Atomically verify billing balance, create Discharge record, mark Admission as DISCHARGED,
    and release any allocated Bed back to AVAILABLE.
    """
    with transaction.atomic():
        try:
            admission = (
                Admission.objects.select_for_update()
                .select_related("patient", "attending_doctor", "department")
                .get(pk=admission_id)
            )
        except Admission.DoesNotExist:
            raise ValidationError({"admission": "Selected admission does not exist."})

        if admission.status != Admission.Status.ADMITTED:
            raise ValidationError(
                {"admission": f"Admission {admission.admission_number} cannot be discharged (current status: {admission.status})."}
            )

        if hasattr(admission, "discharge"):
            raise ValidationError({"admission": "This admission already has a discharge record."})

        billing_summary = get_admission_billing_summary(admission)
        outstanding = billing_summary["outstanding_balance"]

        discharge_status = Discharge.Status.COMPLETED
        if outstanding > Decimal("0.00"):
            if not admin_override:
                raise ValidationError(
                    {
                        "outstanding_balance": (
                            f"Discharge blocked: Outstanding balance of {outstanding} must be paid "
                            "before discharge."
                        )
                    }
                )
            if user.role != User.Role.ADMIN and not user.is_superuser:
                raise PermissionDenied(
                    "Only an Administrator can override the zero-balance discharge requirement."
                )
            if not override_reason.strip():
                raise ValidationError(
                    {"override_reason": "A mandatory reason is required for an Admin balance override."}
                )
            discharge_status = Discharge.Status.ADMIN_OVERRIDE

        discharge = Discharge.objects.create(
            patient=admission.patient,
            admission=admission,
            final_diagnosis=final_diagnosis,
            discharge_summary=discharge_summary,
            medication_advice=medication_advice,
            follow_up_instructions=follow_up_instructions,
            discharge_status=discharge_status,
            override_reason=override_reason.strip() if discharge_status == Discharge.Status.ADMIN_OVERRIDE else "",
            discharged_by=user,
        )

        admission.status = Admission.Status.DISCHARGED
        admission.save(update_fields=["status", "updated_at"])

        # Release allocated bed(s) back to AVAILABLE atomically
        active_allocs = BedAllocation.objects.select_for_update().select_related("bed").filter(
            admission=admission, is_active=True
        )
        released_beds = []
        for alloc in active_allocs:
            alloc.is_active = False
            alloc.released_at = timezone.now()
            alloc.released_by = user
            alloc.save(update_fields=["is_active", "released_at", "released_by"])

            bed = Bed.objects.select_for_update().get(pk=alloc.bed_id)
            bed.status = Bed.Status.AVAILABLE
            bed.save(update_fields=["status", "updated_at"])
            released_beds.append(bed.bed_number)

        log_audit(
            user=user,
            action="PATIENT_DISCHARGED_OVERRIDE"
            if discharge_status == Discharge.Status.ADMIN_OVERRIDE
            else "PATIENT_DISCHARGED",
            entity_type="Discharge",
            entity_id=discharge.id,
            description=(
                f"Discharged {admission.patient.full_name} ({admission.admission_number}). "
                f"Status={discharge_status}. Released beds={released_beds}. "
                f"Outstanding={outstanding}."
            ),
            metadata={
                "admission_id": admission.id,
                "outstanding_balance": str(outstanding),
                "override_reason": discharge.override_reason,
                "released_beds": released_beds,
            },
            request=request,
        )
        return discharge

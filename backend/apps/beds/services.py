from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from apps.accounts.services import log_audit
from apps.admissions.models import Admission
from apps.beds.models import Bed, BedAllocation


def allocate_bed_atomic(*, admission_id: int, bed_id: int, user, notes: str = "", request=None) -> BedAllocation:
    """
    Atomically allocate an AVAILABLE bed to an active ADMITTED inpatient admission.
    Uses SELECT FOR UPDATE to prevent race conditions.
    """
    with transaction.atomic():
        try:
            bed = Bed.objects.select_for_update().select_related("ward").get(pk=bed_id)
        except Bed.DoesNotExist:
            raise ValidationError({"bed_id": "Selected bed does not exist."})

        try:
            admission = Admission.objects.select_for_update().select_related("patient").get(pk=admission_id)
        except Admission.DoesNotExist:
            raise ValidationError({"admission_id": "Selected admission does not exist."})

        if admission.status != Admission.Status.ADMITTED:
            raise ValidationError(
                {"admission_id": f"Cannot allocate a bed to an admission with status {admission.status}."}
            )

        if bed.status != Bed.Status.AVAILABLE:
            raise ValidationError(
                {"bed_id": f"Bed {bed.bed_number} is currently {bed.status} and cannot be allocated."}
            )

        if BedAllocation.objects.filter(bed=bed, is_active=True).exists():
            raise ValidationError({"bed_id": f"Bed {bed.bed_number} already has an active allocation."})

        if BedAllocation.objects.filter(admission=admission, is_active=True).exists():
            raise ValidationError(
                {"admission_id": f"Admission {admission.admission_number} already has an allocated bed. Release it first."}
            )

        allocation = BedAllocation.objects.create(
            admission=admission,
            bed=bed,
            is_active=True,
            allocated_by=user,
            notes=notes,
        )
        bed.status = Bed.Status.OCCUPIED
        bed.save(update_fields=["status", "updated_at"])

        log_audit(
            user=user,
            action="BED_ALLOCATED",
            entity_type="BedAllocation",
            entity_id=allocation.id,
            description=f"Allocated bed {bed.ward.name}/{bed.bed_number} to {admission.admission_number} ({admission.patient.full_name})",
            metadata={"bed_id": bed.id, "admission_id": admission.id},
            request=request,
        )
        return allocation


def release_bed_atomic(*, bed_id: int, user, target_status: str = Bed.Status.AVAILABLE, notes: str = "", request=None) -> Bed:
    """
    Atomically release a bed from any active BedAllocation and update its status.
    """
    if target_status not in (Bed.Status.AVAILABLE, Bed.Status.CLEANING, Bed.Status.MAINTENANCE):
        raise ValidationError({"status": "Target bed status after release must be AVAILABLE, CLEANING, or MAINTENANCE."})

    with transaction.atomic():
        try:
            bed = Bed.objects.select_for_update().select_related("ward").get(pk=bed_id)
        except Bed.DoesNotExist:
            raise ValidationError({"bed_id": "Selected bed does not exist."})

        active_alloc = BedAllocation.objects.select_for_update().filter(bed=bed, is_active=True).first()
        if active_alloc:
            active_alloc.is_active = False
            active_alloc.released_at = timezone.now()
            active_alloc.released_by = user
            if notes:
                active_alloc.notes = f"{active_alloc.notes}\nRelease note: {notes}".strip()
            active_alloc.save(update_fields=["is_active", "released_at", "released_by", "notes"])

        bed.status = target_status
        bed.save(update_fields=["status", "updated_at"])

        log_audit(
            user=user,
            action="BED_RELEASED",
            entity_type="Bed",
            entity_id=bed.id,
            description=f"Released bed {bed.ward.name}/{bed.bed_number} to {target_status}",
            metadata={"bed_id": bed.id, "target_status": target_status},
            request=request,
        )
        return bed

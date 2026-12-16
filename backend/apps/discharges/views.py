from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.admissions.models import Admission
from apps.admissions.serializers import AdmissionSerializer
from apps.billing.serializers import BillSerializer
from apps.discharges.models import Discharge
from apps.discharges.serializers import DischargeSerializer
from apps.discharges.services import get_admission_billing_summary, process_discharge_atomic
from apps.patients.serializers import PatientSerializer


class DischargeViewSet(viewsets.ModelViewSet):
    """Patient IPD discharge workflow and preview endpoint."""

    queryset = Discharge.objects.select_related("patient", "admission", "discharged_by").all()
    serializer_class = DischargeSerializer
    permission_classes = [RoleBasedPermission]
    http_method_names = ["get", "post", "head", "options"]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["patient", "discharge_status"]
    search_fields = [
        "discharge_number",
        "patient__full_name",
        "patient__uhid",
        "admission__admission_number",
        "final_diagnosis",
    ]
    ordering_fields = ["discharge_date", "created_at"]

    action_roles = {
        "list": (User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING, User.Role.RECEPTION),
        "retrieve": (User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING, User.Role.RECEPTION),
        "preview": (User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "create": (User.Role.DOCTOR, User.Role.BILLING),
    }

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        discharge = process_discharge_atomic(
            admission_id=serializer.validated_data["admission"].id,
            final_diagnosis=serializer.validated_data["final_diagnosis"],
            discharge_summary=serializer.validated_data["discharge_summary"],
            medication_advice=serializer.validated_data.get("medication_advice", ""),
            follow_up_instructions=serializer.validated_data.get("follow_up_instructions", ""),
            admin_override=serializer.validated_data.get("admin_override", False),
            override_reason=serializer.validated_data.get("override_reason", ""),
            user=request.user,
            request=request,
        )
        return Response(DischargeSerializer(discharge).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"], url_path="preview")
    def preview(self, request):
        """Return admission, patient, allocated bed, and billing balance summary prior to discharge."""
        admission_id = request.query_params.get("admission_id")
        if not admission_id:
            return Response(
                {"detail": "admission_id query parameter is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            admission = Admission.objects.select_related(
                "patient", "attending_doctor", "department"
            ).get(pk=admission_id)
        except Admission.DoesNotExist:
            return Response({"detail": "Admission not found."}, status=status.HTTP_404_NOT_FOUND)

        summary = get_admission_billing_summary(admission)
        return Response(
            {
                "patient": PatientSerializer(admission.patient).data,
                "admission": AdmissionSerializer(admission).data,
                "bills": BillSerializer(summary["bills"], many=True).data,
                "total_amount": summary["total_amount"],
                "total_paid": summary["total_paid"],
                "outstanding_balance": summary["outstanding_balance"],
                "can_discharge": (
                    admission.status == Admission.Status.ADMITTED
                    and summary["outstanding_balance"] == 0
                ),
            }
        )

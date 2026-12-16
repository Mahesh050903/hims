from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.accounts.services import log_audit
from apps.patients.models import Patient
from apps.patients.serializers import PatientSerializer


class PatientViewSet(viewsets.ModelViewSet):
    """Patient CRUD and comprehensive clinical/financial history endpoint."""

    queryset = Patient.objects.all()
    serializer_class = PatientSerializer
    permission_classes = [RoleBasedPermission]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["gender", "blood_group", "registration_date"]
    search_fields = ["uhid", "full_name", "phone", "email"]
    ordering_fields = ["created_at", "full_name", "registration_date", "uhid"]

    action_roles = {
        "list": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING, User.Role.LAB),
        "retrieve": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING, User.Role.LAB),
        "history": (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE, User.Role.BILLING),
        "create": (User.Role.RECEPTION,),
        "update": (User.Role.RECEPTION,),
        "partial_update": (User.Role.RECEPTION,),
    }

    def perform_create(self, serializer):
        patient = serializer.save(created_by=self.request.user)
        log_audit(
            user=self.request.user,
            action="PATIENT_REGISTERED",
            entity_type="Patient",
            entity_id=patient.id,
            description=f"Registered patient {patient.uhid} ({patient.full_name})",
            request=self.request,
        )

    def perform_update(self, serializer):
        patient = serializer.save()
        log_audit(
            user=self.request.user,
            action="PATIENT_UPDATED",
            entity_type="Patient",
            entity_id=patient.id,
            description=f"Updated patient {patient.uhid} ({patient.full_name})",
            request=self.request,
        )

    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None):
        """Return complete patient profile with appointments, consultations, admissions, bills, payments, discharges, and lab orders."""
        patient = self.get_object()

        from apps.appointments.serializers import AppointmentSerializer
        from apps.consultations.serializers import ConsultationSerializer
        from apps.admissions.serializers import AdmissionSerializer
        from apps.billing.serializers import BillSerializer, PaymentSerializer
        from apps.billing.models import Payment
        from apps.discharges.serializers import DischargeSerializer
        from apps.lab.serializers import LabTestOrderSerializer

        appointments = patient.appointments.select_related("doctor", "department").order_by("-appointment_date", "-time_slot")
        consultations = patient.consultations.select_related("doctor", "appointment").prefetch_related("prescription__items").order_by("-visit_date")
        admissions = patient.admissions.select_related("attending_doctor", "department").prefetch_related("bed_allocations__bed__ward").order_by("-admission_date")
        bills = patient.bills.select_related("admission").prefetch_related("items", "payments").order_by("-bill_date", "-created_at")
        payments = Payment.objects.filter(bill__patient=patient).select_related("bill", "received_by").order_by("-payment_date")
        discharges = patient.discharges.select_related("admission", "discharged_by").order_by("-discharge_date")
        lab_orders = patient.lab_orders.select_related("doctor", "updated_by").order_by("-ordered_at")

        return Response(
            {
                "patient": PatientSerializer(patient).data,
                "appointments": AppointmentSerializer(appointments, many=True).data,
                "consultations": ConsultationSerializer(consultations, many=True).data,
                "admissions": AdmissionSerializer(admissions, many=True).data,
                "bills": BillSerializer(bills, many=True).data,
                "payments": PaymentSerializer(payments, many=True).data,
                "discharges": DischargeSerializer(discharges, many=True).data,
                "lab_orders": LabTestOrderSerializer(lab_orders, many=True).data,
            }
        )

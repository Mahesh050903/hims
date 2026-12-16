import csv
from datetime import timedelta
from decimal import Decimal
from django.db import connection
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate, TruncMonth
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import User
from apps.accounts.permissions import RoleBasedPermission
from apps.admissions.models import Admission
from apps.admissions.serializers import AdmissionSerializer
from apps.appointments.models import Appointment
from apps.appointments.serializers import AppointmentSerializer
from apps.beds.models import Bed, Ward
from apps.billing.models import Bill, BillItem, Payment
from apps.billing.serializers import BillSerializer
from apps.discharges.models import Discharge
from apps.discharges.serializers import DischargeSerializer
from apps.doctors.models import Doctor
from apps.lab.models import LabTestOrder
from apps.patients.models import Patient
from apps.patients.serializers import PatientSerializer


class HealthCheckView(APIView):
    """Public health-check verifying API and PostgreSQL database connectivity."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        db_status = "ok"
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1;")
                cursor.fetchone()
        except Exception as exc:
            return Response(
                {"status": "error", "database": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "status": "ok",
                "service": "MedCore HIMS API",
                "database": db_status,
                "timestamp": timezone.now().isoformat(),
            },
            status=status.HTTP_200_OK,
        )


def _parse_date_range(request):
    start_str = request.query_params.get("start_date")
    end_str = request.query_params.get("end_date")
    start_date = None
    end_date = None
    if start_str:
        try:
            start_date = timezone.datetime.strptime(start_str, "%Y-%m-%d").date()
        except ValueError:
            pass
    if end_str:
        try:
            end_date = timezone.datetime.strptime(end_str, "%Y-%m-%d").date()
        except ValueError:
            pass
    return start_date, end_date


class DashboardStatsView(APIView):
    """Aggregated hospital KPIs, charts, and recent activity tables from PostgreSQL."""

    permission_classes = [RoleBasedPermission]
    allowed_roles = (
        User.Role.RECEPTION,
        User.Role.DOCTOR,
        User.Role.NURSE,
        User.Role.BILLING,
        User.Role.LAB,
    )

    def get(self, request):
        today = timezone.localdate()
        start_date, end_date = _parse_date_range(request)

        patients_qs = Patient.objects.all()
        appointments_qs = Appointment.objects.all()
        admissions_qs = Admission.objects.all()
        payments_qs = Payment.objects.all()
        bills_qs = Bill.objects.all()

        if start_date:
            patients_qs = patients_qs.filter(registration_date__gte=start_date)
            appointments_qs = appointments_qs.filter(appointment_date__gte=start_date)
            admissions_qs = admissions_qs.filter(admission_date__date__gte=start_date)
            payments_qs = payments_qs.filter(payment_date__date__gte=start_date)
            bills_qs = bills_qs.filter(bill_date__gte=start_date)
        if end_date:
            patients_qs = patients_qs.filter(registration_date__lte=end_date)
            appointments_qs = appointments_qs.filter(appointment_date__lte=end_date)
            admissions_qs = admissions_qs.filter(admission_date__date__lte=end_date)
            payments_qs = payments_qs.filter(payment_date__date__lte=end_date)
            bills_qs = bills_qs.filter(bill_date__lte=end_date)

        total_patients = patients_qs.count()
        todays_appointments_qs = (
            Appointment.objects.filter(appointment_date=today)
            .select_related("patient", "doctor", "department")
            .order_by("time_slot")
        )
        todays_appointments_count = todays_appointments_qs.count()
        active_admissions_count = Admission.objects.filter(status=Admission.Status.ADMITTED).count()

        bed_counts = Bed.objects.aggregate(
            total=Count("id"),
            occupied=Count("id", filter=Q(status=Bed.Status.OCCUPIED)),
            available=Count("id", filter=Q(status=Bed.Status.AVAILABLE)),
            cleaning=Count("id", filter=Q(status=Bed.Status.CLEANING)),
            maintenance=Count("id", filter=Q(status=Bed.Status.MAINTENANCE)),
        )

        pending_agg = bills_qs.filter(outstanding_balance__gt=Decimal("0.00")).aggregate(
            total_pending=Sum("outstanding_balance"),
            pending_count=Count("id"),
        )
        total_revenue = payments_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")

        # Weekly appointments chart (last 7 days including today)
        week_start = today - timedelta(days=6)
        appt_by_day_qs = (
            Appointment.objects.filter(appointment_date__gte=week_start, appointment_date__lte=today)
            .values("appointment_date")
            .annotate(
                total=Count("id"),
                completed=Count("id", filter=Q(status=Appointment.Status.COMPLETED)),
                cancelled=Count("id", filter=Q(status=Appointment.Status.CANCELLED)),
            )
            .order_by("appointment_date")
        )
        appt_day_map = {row["appointment_date"]: row for row in appt_by_day_qs}
        weekly_appointments = []
        for i in range(7):
            d = week_start + timedelta(days=i)
            row = appt_day_map.get(d, {})
            weekly_appointments.append(
                {
                    "date": d.isoformat(),
                    "label": d.strftime("%a %d"),
                    "total": row.get("total", 0),
                    "completed": row.get("completed", 0),
                    "cancelled": row.get("cancelled", 0),
                }
            )

        # Monthly patient registrations chart (last 6 months)
        six_months_ago = (today.replace(day=1) - timedelta(days=150)).replace(day=1)
        monthly_reg_qs = (
            Patient.objects.filter(registration_date__gte=six_months_ago)
            .annotate(month=TruncMonth("registration_date"))
            .values("month")
            .annotate(count=Count("id"))
            .order_by("month")
        )
        monthly_registrations = [
            {
                "month": row["month"].strftime("%Y-%m"),
                "label": row["month"].strftime("%b %Y"),
                "count": row["count"],
            }
            for row in monthly_reg_qs
        ]

        # Bed occupancy statistics by ward
        ward_stats = (
            Ward.objects.filter(is_active=True)
            .annotate(
                available=Count("beds", filter=Q(beds__status=Bed.Status.AVAILABLE)),
                occupied=Count("beds", filter=Q(beds__status=Bed.Status.OCCUPIED)),
                cleaning=Count("beds", filter=Q(beds__status=Bed.Status.CLEANING)),
                maintenance=Count("beds", filter=Q(beds__status=Bed.Status.MAINTENANCE)),
            )
            .values("id", "name", "ward_type", "available", "occupied", "cleaning", "maintenance")
        )

        # Revenue overview (last 6 months)
        monthly_rev_qs = (
            Payment.objects.filter(payment_date__date__gte=six_months_ago)
            .annotate(month=TruncMonth("payment_date"))
            .values("month")
            .annotate(amount=Sum("amount"))
            .order_by("month")
        )
        revenue_overview = [
            {
                "month": row["month"].strftime("%Y-%m"),
                "label": row["month"].strftime("%b %Y"),
                "revenue": float(row["amount"] or 0),
            }
            for row in monthly_rev_qs
        ]

        recent_patients = Patient.objects.order_by("-created_at")[:5]
        recent_admissions = (
            Admission.objects.select_related("patient", "attending_doctor", "department")
            .prefetch_related("bed_allocations__bed__ward")
            .order_by("-admission_date")[:5]
        )
        pending_bills = (
            Bill.objects.filter(outstanding_balance__gt=Decimal("0.00"))
            .select_related("patient", "admission")
            .order_by("-bill_date", "-created_at")[:5]
        )

        return Response(
            {
                "summary": {
                    "total_patients": total_patients,
                    "todays_appointments": todays_appointments_count,
                    "active_admissions": active_admissions_count,
                    "occupied_beds": bed_counts["occupied"] or 0,
                    "available_beds": bed_counts["available"] or 0,
                    "cleaning_beds": bed_counts["cleaning"] or 0,
                    "maintenance_beds": bed_counts["maintenance"] or 0,
                    "total_beds": bed_counts["total"] or 0,
                    "pending_payments": float(pending_agg["total_pending"] or 0),
                    "pending_bills_count": pending_agg["pending_count"] or 0,
                    "total_revenue": float(total_revenue),
                    "pending_lab_orders": LabTestOrder.objects.exclude(
                        status__in=[LabTestOrder.Status.COMPLETED, LabTestOrder.Status.CANCELLED]
                    ).count(),
                },
                "charts": {
                    "weekly_appointments": weekly_appointments,
                    "monthly_registrations": monthly_registrations,
                    "revenue_overview": revenue_overview,
                    "bed_occupancy_by_ward": list(ward_stats),
                    "bed_status_breakdown": [
                        {"name": "Available", "value": bed_counts["available"] or 0},
                        {"name": "Occupied", "value": bed_counts["occupied"] or 0},
                        {"name": "Cleaning", "value": bed_counts["cleaning"] or 0},
                        {"name": "Maintenance", "value": bed_counts["maintenance"] or 0},
                    ],
                },
                "tables": {
                    "todays_appointments": AppointmentSerializer(todays_appointments_qs[:8], many=True).data,
                    "recent_patients": PatientSerializer(recent_patients, many=True).data,
                    "recent_admissions": AdmissionSerializer(recent_admissions, many=True).data,
                    "pending_payments": BillSerializer(pending_bills, many=True).data,
                },
            }
        )


class DashboardAppointmentsView(APIView):
    """Today's appointments and daily schedule analytics."""

    permission_classes = [RoleBasedPermission]
    allowed_roles = (User.Role.RECEPTION, User.Role.DOCTOR, User.Role.NURSE)

    def get(self, request):
        date_str = request.query_params.get("date")
        target_date = timezone.localdate()
        if date_str:
            try:
                target_date = timezone.datetime.strptime(date_str, "%Y-%m-%d").date()
            except ValueError:
                pass

        qs = Appointment.objects.filter(appointment_date=target_date).select_related(
            "patient", "doctor", "department"
        ).order_by("time_slot")
        return Response(
            {
                "date": target_date.isoformat(),
                "count": qs.count(),
                "appointments": AppointmentSerializer(qs, many=True).data,
            }
        )


class DashboardRevenueView(APIView):
    """Detailed revenue analytics by date, payment mode, and billing category."""

    permission_classes = [RoleBasedPermission]
    allowed_roles = (User.Role.BILLING,)

    def get(self, request):
        start_date, end_date = _parse_date_range(request)
        payments = Payment.objects.all()
        items = BillItem.objects.all()

        if start_date:
            payments = payments.filter(payment_date__date__gte=start_date)
            items = items.filter(bill__bill_date__gte=start_date)
        if end_date:
            payments = payments.filter(payment_date__date__lte=end_date)
            items = items.filter(bill__bill_date__lte=end_date)

        by_mode = (
            payments.values("payment_mode")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("-total")
        )
        by_category = (
            items.values("category")
            .annotate(total=Sum("total_price"), count=Count("id"))
            .order_by("-total")
        )
        daily = (
            payments.annotate(day=TruncDate("payment_date"))
            .values("day")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("day")
        )

        return Response(
            {
                "total_collected": float(payments.aggregate(t=Sum("amount"))["t"] or 0),
                "by_mode": [
                    {"mode": r["payment_mode"], "total": float(r["total"] or 0), "count": r["count"]}
                    for r in by_mode
                ],
                "by_category": [
                    {"category": r["category"], "total": float(r["total"] or 0), "count": r["count"]}
                    for r in by_category
                ],
                "daily": [
                    {"date": r["day"].isoformat(), "total": float(r["total"] or 0), "count": r["count"]}
                    for r in daily
                ],
            }
        )


class ReportsView(APIView):
    """
    Comprehensive clinical, operational, and financial reports with filters and CSV export.
    Report types: patients, appointments, doctor-appointments, admissions,
                  bed-occupancy, revenue, outstanding-dues, discharges.
    """

    permission_classes = [RoleBasedPermission]
    allowed_roles = (
        User.Role.RECEPTION,
        User.Role.DOCTOR,
        User.Role.NURSE,
        User.Role.BILLING,
        User.Role.LAB,
    )

    def _csv_response(self, filename: str, headers: list, rows: list):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        writer = csv.writer(response)
        writer.writerow(headers)
        for row in rows:
            writer.writerow(row)
        return response

    def get(self, request, report_type: str):
        start_date, end_date = _parse_date_range(request)
        search = request.query_params.get("search", "").strip()
        status_filter = request.query_params.get("status", "").strip()
        export_fmt = request.query_params.get("export", "").strip().lower()

        if report_type == "patients":
            qs = Patient.objects.all()
            if start_date:
                qs = qs.filter(registration_date__gte=start_date)
            if end_date:
                qs = qs.filter(registration_date__lte=end_date)
            if search:
                qs = qs.filter(
                    Q(uhid__icontains=search)
                    | Q(full_name__icontains=search)
                    | Q(phone__icontains=search)
                )
            if export_fmt == "csv":
                rows = [
                    [p.uhid, p.full_name, p.gender, p.computed_age, p.phone, p.blood_group, p.registration_date]
                    for p in qs
                ]
                return self._csv_response(
                    "patient_registrations.csv",
                    ["UHID", "Full Name", "Gender", "Age", "Phone", "Blood Group", "Registration Date"],
                    rows,
                )
            return Response({"results": PatientSerializer(qs[:200], many=True).data, "count": qs.count()})

        if report_type == "appointments":
            qs = Appointment.objects.select_related("patient", "doctor", "department").all()
            if start_date:
                qs = qs.filter(appointment_date__gte=start_date)
            if end_date:
                qs = qs.filter(appointment_date__lte=end_date)
            if status_filter:
                qs = qs.filter(status=status_filter)
            if search:
                qs = qs.filter(
                    Q(appointment_number__icontains=search)
                    | Q(patient__full_name__icontains=search)
                    | Q(doctor__full_name__icontains=search)
                )
            if export_fmt == "csv":
                rows = [
                    [a.appointment_number, a.patient.uhid, a.patient.full_name, a.doctor.full_name, a.department.name, a.appointment_date, a.time_slot, a.status]
                    for a in qs
                ]
                return self._csv_response(
                    "appointments_report.csv",
                    ["Appointment #", "UHID", "Patient", "Doctor", "Department", "Date", "Time", "Status"],
                    rows,
                )
            return Response({"results": AppointmentSerializer(qs[:200], many=True).data, "count": qs.count()})

        if report_type == "doctor-appointments":
            qs = Doctor.objects.select_related("department").all()
            if search:
                qs = qs.filter(Q(full_name__icontains=search) | Q(specialization__icontains=search))
            appt_filter = Q()
            if start_date:
                appt_filter &= Q(appointments__appointment_date__gte=start_date)
            if end_date:
                appt_filter &= Q(appointments__appointment_date__lte=end_date)

            summary = qs.annotate(
                total_appointments=Count("appointments", filter=appt_filter),
                completed_appointments=Count(
                    "appointments",
                    filter=appt_filter & Q(appointments__status=Appointment.Status.COMPLETED),
                ),
                cancelled_appointments=Count(
                    "appointments",
                    filter=appt_filter & Q(appointments__status=Appointment.Status.CANCELLED),
                ),
            )
            data = [
                {
                    "doctor_id": d.doctor_id,
                    "doctor_name": d.full_name,
                    "department": d.department.name,
                    "specialization": d.specialization,
                    "total_appointments": d.total_appointments,
                    "completed_appointments": d.completed_appointments,
                    "cancelled_appointments": d.cancelled_appointments,
                }
                for d in summary
            ]
            if export_fmt == "csv":
                rows = [
                    [r["doctor_id"], r["doctor_name"], r["department"], r["specialization"], r["total_appointments"], r["completed_appointments"], r["cancelled_appointments"]]
                    for r in data
                ]
                return self._csv_response(
                    "doctor_appointments_report.csv",
                    ["Doctor ID", "Doctor", "Department", "Specialization", "Total", "Completed", "Cancelled"],
                    rows,
                )
            return Response({"results": data, "count": len(data)})

        if report_type == "admissions":
            qs = Admission.objects.select_related("patient", "attending_doctor", "department").prefetch_related("bed_allocations__bed__ward")
            if start_date:
                qs = qs.filter(admission_date__date__gte=start_date)
            if end_date:
                qs = qs.filter(admission_date__date__lte=end_date)
            if status_filter:
                qs = qs.filter(status=status_filter)
            if search:
                qs = qs.filter(
                    Q(admission_number__icontains=search)
                    | Q(patient__full_name__icontains=search)
                    | Q(attending_doctor__full_name__icontains=search)
                )
            if export_fmt == "csv":
                rows = [
                    [a.admission_number, a.patient.uhid, a.patient.full_name, a.attending_doctor.full_name, a.department.name, a.admission_date.strftime("%Y-%m-%d %H:%M"), a.status]
                    for a in qs
                ]
                return self._csv_response(
                    "admissions_report.csv",
                    ["Admission #", "UHID", "Patient", "Attending Doctor", "Department", "Admission Date", "Status"],
                    rows,
                )
            return Response({"results": AdmissionSerializer(qs[:200], many=True).data, "count": qs.count()})

        if report_type == "bed-occupancy":
            wards = Ward.objects.annotate(
                total_beds=Count("beds"),
                available_beds=Count("beds", filter=Q(beds__status=Bed.Status.AVAILABLE)),
                occupied_beds=Count("beds", filter=Q(beds__status=Bed.Status.OCCUPIED)),
                cleaning_beds=Count("beds", filter=Q(beds__status=Bed.Status.CLEANING)),
                maintenance_beds=Count("beds", filter=Q(beds__status=Bed.Status.MAINTENANCE)),
            )
            data = [
                {
                    "ward_code": w.ward_code,
                    "ward_name": w.name,
                    "ward_type": w.ward_type,
                    "floor": w.floor,
                    "total_beds": w.total_beds,
                    "available_beds": w.available_beds,
                    "occupied_beds": w.occupied_beds,
                    "cleaning_beds": w.cleaning_beds,
                    "maintenance_beds": w.maintenance_beds,
                    "occupancy_rate": round((w.occupied_beds / w.total_beds) * 100, 1) if w.total_beds else 0.0,
                }
                for w in wards
            ]
            if export_fmt == "csv":
                rows = [
                    [r["ward_code"], r["ward_name"], r["ward_type"], r["floor"], r["total_beds"], r["available_beds"], r["occupied_beds"], f"{r['occupancy_rate']}%"]
                    for r in data
                ]
                return self._csv_response(
                    "bed_occupancy_report.csv",
                    ["Ward Code", "Ward Name", "Type", "Floor", "Total", "Available", "Occupied", "Occupancy %"],
                    rows,
                )
            return Response({"results": data, "count": len(data)})

        if report_type == "revenue":
            qs = Payment.objects.select_related("bill__patient", "received_by").all()
            if start_date:
                qs = qs.filter(payment_date__date__gte=start_date)
            if end_date:
                qs = qs.filter(payment_date__date__lte=end_date)
            if status_filter:
                qs = qs.filter(payment_mode=status_filter)
            if search:
                qs = qs.filter(
                    Q(payment_number__icontains=search)
                    | Q(bill__bill_number__icontains=search)
                    | Q(bill__patient__full_name__icontains=search)
                )
            total = qs.aggregate(t=Sum("amount"))["t"] or Decimal("0.00")
            data = [
                {
                    "payment_number": p.payment_number,
                    "bill_number": p.bill.bill_number,
                    "patient_name": p.bill.patient.full_name,
                    "patient_uhid": p.bill.patient.uhid,
                    "amount": float(p.amount),
                    "payment_mode": p.payment_mode,
                    "transaction_reference": p.transaction_reference,
                    "payment_date": p.payment_date.isoformat(),
                }
                for p in qs[:200]
            ]
            if export_fmt == "csv":
                rows = [
                    [p.payment_number, p.bill.bill_number, p.bill.patient.full_name, p.amount, p.payment_mode, p.transaction_reference, p.payment_date.strftime("%Y-%m-%d %H:%M")]
                    for p in qs
                ]
                return self._csv_response(
                    "revenue_report.csv",
                    ["Payment #", "Bill #", "Patient", "Amount", "Mode", "Reference", "Date"],
                    rows,
                )
            return Response({"results": data, "count": qs.count(), "total_revenue": float(total)})

        if report_type == "outstanding-dues":
            qs = Bill.objects.filter(outstanding_balance__gt=Decimal("0.00")).select_related("patient", "admission")
            if start_date:
                qs = qs.filter(bill_date__gte=start_date)
            if end_date:
                qs = qs.filter(bill_date__lte=end_date)
            if search:
                qs = qs.filter(
                    Q(bill_number__icontains=search)
                    | Q(patient__full_name__icontains=search)
                    | Q(patient__uhid__icontains=search)
                )
            total_due = qs.aggregate(t=Sum("outstanding_balance"))["t"] or Decimal("0.00")
            if export_fmt == "csv":
                rows = [
                    [b.bill_number, b.patient.uhid, b.patient.full_name, b.bill_date, b.grand_total, b.total_paid, b.outstanding_balance, b.payment_status]
                    for b in qs
                ]
                return self._csv_response(
                    "outstanding_dues_report.csv",
                    ["Bill #", "UHID", "Patient", "Bill Date", "Grand Total", "Total Paid", "Outstanding", "Status"],
                    rows,
                )
            return Response(
                {
                    "results": BillSerializer(qs[:200], many=True).data,
                    "count": qs.count(),
                    "total_outstanding": float(total_due),
                }
            )

        if report_type == "discharges":
            qs = Discharge.objects.select_related("patient", "admission", "discharged_by").all()
            if start_date:
                qs = qs.filter(discharge_date__date__gte=start_date)
            if end_date:
                qs = qs.filter(discharge_date__date__lte=end_date)
            if status_filter:
                qs = qs.filter(discharge_status=status_filter)
            if search:
                qs = qs.filter(
                    Q(discharge_number__icontains=search)
                    | Q(patient__full_name__icontains=search)
                    | Q(final_diagnosis__icontains=search)
                )
            if export_fmt == "csv":
                rows = [
                    [d.discharge_number, d.patient.uhid, d.patient.full_name, d.admission.admission_number, d.discharge_date.strftime("%Y-%m-%d %H:%M"), d.final_diagnosis, d.discharge_status]
                    for d in qs
                ]
                return self._csv_response(
                    "discharges_report.csv",
                    ["Discharge #", "UHID", "Patient", "Admission #", "Discharge Date", "Final Diagnosis", "Status"],
                    rows,
                )
            return Response({"results": DischargeSerializer(qs[:200], many=True).data, "count": qs.count()})

        return Response({"detail": f"Unknown report type '{report_type}'."}, status=status.HTTP_404_NOT_FOUND)

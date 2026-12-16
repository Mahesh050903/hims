from datetime import date, time, timedelta
from decimal import Decimal
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from apps.accounts.models import AuditLog, User
from apps.admissions.models import Admission
from apps.beds.models import Bed, Ward
from apps.billing.models import Bill
from apps.doctors.models import Department, Doctor, DoctorAvailability
from apps.lab.models import LabTestOrder
from apps.patients.models import Patient


class HIMSWorkflowAndPermissionsTestCase(APITestCase):
    """Comprehensive tests covering auth, RBAC, business rules, and full patient journey."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_test",
            password="Password@123",
            role=User.Role.ADMIN,
            full_name="Admin User",
        )
        self.reception = User.objects.create_user(
            username="reception_test",
            password="Password@123",
            role=User.Role.RECEPTION,
            full_name="Reception User",
        )
        self.doctor_user = User.objects.create_user(
            username="doctor_test",
            password="Password@123",
            role=User.Role.DOCTOR,
            full_name="Dr. Test",
        )
        self.nurse = User.objects.create_user(
            username="nurse_test",
            password="Password@123",
            role=User.Role.NURSE,
            full_name="Nurse User",
        )
        self.billing = User.objects.create_user(
            username="billing_test",
            password="Password@123",
            role=User.Role.BILLING,
            full_name="Billing User",
        )
        self.lab_user = User.objects.create_user(
            username="lab_test",
            password="Password@123",
            role=User.Role.LAB,
            full_name="Lab User",
        )

        self.dept = Department.objects.create(name="Cardiology", code="CARD")
        self.doctor = Doctor.objects.create(
            user=self.doctor_user,
            full_name="Dr. Test Cardiologist",
            email="dr.test@hospital.demo",
            phone="+91-9000000001",
            department=self.dept,
            specialization="Cardiology",
            qualification="MD, DM",
            experience_years=10,
            consultation_fee=Decimal("700.00"),
            is_active=True,
        )
        self.target_date = timezone.localdate() + timedelta(days=1)
        DoctorAvailability.objects.create(
            doctor=self.doctor,
            day_of_week=self.target_date.weekday(),
            start_time=time(9, 0),
            end_time=time(13, 0),
            slot_duration_minutes=30,
            is_active=True,
        )

        self.ward = Ward.objects.create(
            name="Test ICU",
            ward_type=Ward.WardType.ICU,
            floor="3rd",
        )
        self.bed1 = Bed.objects.create(
            ward=self.ward,
            bed_number="ICU-01",
            room_number="301",
            bed_type=Bed.BedType.ICU,
            daily_charge=Decimal("5000.00"),
            status=Bed.Status.AVAILABLE,
        )
        self.bed2 = Bed.objects.create(
            ward=self.ward,
            bed_number="ICU-02",
            room_number="302",
            bed_type=Bed.BedType.ICU,
            daily_charge=Decimal("5000.00"),
            status=Bed.Status.AVAILABLE,
        )

    def _login(self, username: str, password: str = "Password@123"):
        resp = self.client.post(
            "/api/auth/login/",
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
        return resp.data

    def test_login_valid_and_invalid_credentials(self):
        # Valid login
        data = self._login("admin_test")
        self.assertIn("access", data)
        self.assertIn("refresh", data)
        self.assertEqual(data["user"]["role"], User.Role.ADMIN)

        # Invalid credentials
        self.client.credentials()
        bad = self.client.post(
            "/api/auth/login/",
            {"username": "admin_test", "password": "WrongPassword"},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

    def test_role_permissions_enforced_on_backend(self):
        patient = Patient.objects.create(
            full_name="RBAC Patient",
            age=40,
            gender=Patient.Gender.MALE,
            phone="+91-9111111111",
        )

        # Reception cannot create bills
        self._login("reception_test")
        bill_resp = self.client.post(
            "/api/bills/",
            {"patient": patient.id},
            format="json",
        )
        self.assertEqual(bill_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Billing cannot create patients
        self._login("billing_test")
        pat_resp = self.client.post(
            "/api/patients/",
            {"full_name": "Unauthorized", "age": 25, "gender": "MALE", "phone": "+91-9222222222"},
            format="json",
        )
        self.assertEqual(pat_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Lab cannot allocate beds
        self._login("lab_test")
        bed_resp = self.client.post(
            "/api/beds/allocate/",
            {"admission_id": 1, "bed_id": self.bed1.id},
            format="json",
        )
        self.assertEqual(bed_resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_complete_end_to_end_patient_journey(self):
        # 1. RECEPTION registers two patients -> verify unique UHID
        self._login("reception_test")
        p1_resp = self.client.post(
            "/api/patients/",
            {
                "full_name": "E2E Journey Patient",
                "date_of_birth": "1985-05-15",
                "gender": "MALE",
                "phone": "+91-9888877777",
                "blood_group": "O+",
            },
            format="json",
        )
        self.assertEqual(p1_resp.status_code, status.HTTP_201_CREATED)
        p2_resp = self.client.post(
            "/api/patients/",
            {
                "full_name": "Second Patient",
                "age": 30,
                "gender": "FEMALE",
                "phone": "+91-9888866666",
            },
            format="json",
        )
        self.assertEqual(p2_resp.status_code, status.HTTP_201_CREATED)
        self.assertNotEqual(p1_resp.data["uhid"], p2_resp.data["uhid"])
        patient1_id = p1_resp.data["id"]
        patient2_id = p2_resp.data["id"]

        # 2. RECEPTION books appointment + duplicate slot prevented + invalid slot prevented
        appt_resp = self.client.post(
            "/api/appointments/",
            {
                "patient": patient1_id,
                "doctor": self.doctor.id,
                "department": self.dept.id,
                "appointment_date": self.target_date.isoformat(),
                "time_slot": "09:30:00",
                "reason": "Chest pain evaluation",
            },
            format="json",
        )
        self.assertEqual(appt_resp.status_code, status.HTTP_201_CREATED)
        appt_id = appt_resp.data["id"]

        # Duplicate booking in same slot must fail
        dup_resp = self.client.post(
            "/api/appointments/",
            {
                "patient": patient2_id,
                "doctor": self.doctor.id,
                "department": self.dept.id,
                "appointment_date": self.target_date.isoformat(),
                "time_slot": "09:30:00",
                "reason": "Duplicate slot test",
            },
            format="json",
        )
        self.assertEqual(dup_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Unavailable slot (20:00) must fail
        bad_slot_resp = self.client.post(
            "/api/appointments/",
            {
                "patient": patient2_id,
                "doctor": self.doctor.id,
                "department": self.dept.id,
                "appointment_date": self.target_date.isoformat(),
                "time_slot": "20:00:00",
                "reason": "After hours",
            },
            format="json",
        )
        self.assertEqual(bad_slot_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Check-in patient
        checkin_resp = self.client.post(f"/api/appointments/{appt_id}/check-in/", format="json")
        self.assertEqual(checkin_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(checkin_resp.data["status"], "CHECKED_IN")

        # 3. DOCTOR creates consultation + prescription + completes appointment
        self._login("doctor_test")
        consult_resp = self.client.post(
            "/api/consultations/",
            {
                "appointment": appt_id,
                "symptoms": "Exertional angina",
                "diagnosis": "Suspected CAD - needs IPD monitoring",
                "clinical_notes": "Advised admission",
                "treatment_advice": "Telemetry & cardiac enzymes",
                "prescription_notes": "Start antiplatelet therapy",
                "prescription_items": [
                    {
                        "medicine_name": "Aspirin",
                        "dosage": "75 mg",
                        "frequency": "Once daily",
                        "duration": "30 days",
                        "instructions": "After breakfast",
                    }
                ],
                "mark_completed": True,
            },
            format="json",
        )
        self.assertEqual(consult_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(consult_resp.data["appointment_status"], "COMPLETED")
        self.assertEqual(len(consult_resp.data["prescription"]["items"]), 1)

        # 4. DOCTOR creates IPD admission + duplicate active admission prevented
        adm_resp = self.client.post(
            "/api/admissions/",
            {
                "patient": patient1_id,
                "attending_doctor": self.doctor.id,
                "reason": "Cardiac telemetry monitoring",
            },
            format="json",
        )
        self.assertEqual(adm_resp.status_code, status.HTTP_201_CREATED)
        admission_id = adm_resp.data["id"]

        dup_adm_resp = self.client.post(
            "/api/admissions/",
            {
                "patient": patient1_id,
                "attending_doctor": self.doctor.id,
                "reason": "Duplicate admission test",
            },
            format="json",
        )
        self.assertEqual(dup_adm_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Admit patient2 so we can test occupied bed rejection
        adm2_resp = self.client.post(
            "/api/admissions/",
            {
                "patient": patient2_id,
                "attending_doctor": self.doctor.id,
                "reason": "Observation",
            },
            format="json",
        )
        self.assertEqual(adm2_resp.status_code, status.HTTP_201_CREATED)
        admission2_id = adm2_resp.data["id"]

        # 5. NURSE allocates bed1 to admission1 & updates nursing notes
        self._login("nurse_test")
        alloc_resp = self.client.post(
            "/api/beds/allocate/",
            {"admission_id": admission_id, "bed_id": self.bed1.id},
            format="json",
        )
        self.assertEqual(alloc_resp.status_code, status.HTTP_201_CREATED)
        self.bed1.refresh_from_db()
        self.assertEqual(self.bed1.status, Bed.Status.OCCUPIED)

        # Attempting to allocate occupied bed1 to admission2 must fail
        occ_resp = self.client.post(
            "/api/beds/allocate/",
            {"admission_id": admission2_id, "bed_id": self.bed1.id},
            format="json",
        )
        self.assertEqual(occ_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Nurse updates nursing notes
        notes_resp = self.client.patch(
            f"/api/admissions/{admission_id}/nursing-notes/",
            {"nursing_notes": "Vitals stable at 120/80 mmHg"},
            format="json",
        )
        self.assertEqual(notes_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(notes_resp.data["nursing_notes"], "Vitals stable at 120/80 mmHg")

        # 6. BILLING generates bill, adds items, verifies Decimal calculation, records partial & full payment
        self._login("billing_test")
        bill_resp = self.client.post(
            "/api/bills/",
            {
                "patient": patient1_id,
                "admission": admission_id,
                "discount": "500.00",
                "tax": "200.00",
                "initial_items": [
                    {
                        "category": "ROOM_BED",
                        "description": "ICU Bed (1 day)",
                        "quantity": 1,
                        "unit_price": "5000.00",
                    },
                    {
                        "category": "CONSULTATION",
                        "description": "Cardiology Consultation",
                        "quantity": 1,
                        "unit_price": "700.00",
                    },
                ],
            },
            format="json",
        )
        self.assertEqual(bill_resp.status_code, status.HTTP_201_CREATED)
        bill_id = bill_resp.data["id"]
        # Subtotal = 5700.00, Grand Total = 5700 - 500 + 200 = 5400.00
        self.assertEqual(Decimal(str(bill_resp.data["subtotal"])), Decimal("5700.00"))
        self.assertEqual(Decimal(str(bill_resp.data["grand_total"])), Decimal("5400.00"))
        self.assertEqual(Decimal(str(bill_resp.data["outstanding_balance"])), Decimal("5400.00"))
        self.assertEqual(bill_resp.data["payment_status"], Bill.PaymentStatus.UNPAID)

        # Partial payment of 2000.00
        pay1 = self.client.post(
            "/api/payments/",
            {"bill": bill_id, "amount": "2000.00", "payment_mode": "UPI", "transaction_reference": "UPI123"},
            format="json",
        )
        self.assertEqual(pay1.status_code, status.HTTP_201_CREATED)
        bill_check = self.client.get(f"/api/bills/{bill_id}/")
        self.assertEqual(Decimal(str(bill_check.data["outstanding_balance"])), Decimal("3400.00"))
        self.assertEqual(bill_check.data["payment_status"], Bill.PaymentStatus.PARTIALLY_PAID)

        # Overpayment (4000.00 > 3400.00) must fail
        overpay = self.client.post(
            "/api/payments/",
            {"bill": bill_id, "amount": "4000.00", "payment_mode": "CASH"},
            format="json",
        )
        self.assertEqual(overpay.status_code, status.HTTP_400_BAD_REQUEST)

        # 7. DISCHARGE blocked when outstanding balance > 0
        blocked_discharge = self.client.post(
            "/api/discharges/",
            {
                "admission": admission_id,
                "final_diagnosis": "Stable Angina",
                "discharge_summary": "Ready for discharge",
            },
            format="json",
        )
        self.assertEqual(blocked_discharge.status_code, status.HTTP_400_BAD_REQUEST)

        # Billing user CANNOT bypass balance via admin_override
        bypass_attempt = self.client.post(
            "/api/discharges/",
            {
                "admission": admission_id,
                "final_diagnosis": "Stable Angina",
                "discharge_summary": "Attempt override",
                "admin_override": True,
                "override_reason": "Unauthorized override attempt",
            },
            format="json",
        )
        self.assertEqual(bypass_attempt.status_code, status.HTTP_403_FORBIDDEN)

        # Record remaining 3400.00 payment
        pay2 = self.client.post(
            "/api/payments/",
            {"bill": bill_id, "amount": "3400.00", "payment_mode": "CARD", "transaction_reference": "CARD999"},
            format="json",
        )
        self.assertEqual(pay2.status_code, status.HTTP_201_CREATED)

        # 8. Successful DISCHARGE when outstanding balance == 0 -> Admission DISCHARGED & Bed released to AVAILABLE
        discharge_resp = self.client.post(
            "/api/discharges/",
            {
                "admission": admission_id,
                "final_diagnosis": "Stable Angina - Managed",
                "discharge_summary": "Patient stabilized and discharged in good condition.",
                "medication_advice": "Continue Aspirin 75mg OD",
                "follow_up_instructions": "OPD review after 7 days",
            },
            format="json",
        )
        self.assertEqual(discharge_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(discharge_resp.data["discharge_status"], "COMPLETED")

        admission_obj = Admission.objects.get(pk=admission_id)
        self.assertEqual(admission_obj.status, Admission.Status.DISCHARGED)

        self.bed1.refresh_from_db()
        self.assertEqual(self.bed1.status, Bed.Status.AVAILABLE)

    def test_admin_override_discharge_creates_audit_log(self):
        patient = Patient.objects.create(
            full_name="Override Patient",
            age=55,
            gender=Patient.Gender.FEMALE,
            phone="+91-9333333333",
        )
        admission = Admission.objects.create(
            patient=patient,
            attending_doctor=self.doctor,
            department=self.dept,
            reason="Emergency observation",
        )
        bill = Bill.objects.create(patient=patient, admission=admission)
        bill.items.create(category="PROCEDURE", description="Emergency ECG", quantity=1, unit_price=Decimal("1000.00"))
        from apps.billing.services import recalculate_bill_totals
        recalculate_bill_totals(bill)

        self._login("admin_test")
        resp = self.client.post(
            "/api/discharges/",
            {
                "admission": admission.id,
                "final_diagnosis": "Observed and stable",
                "discharge_summary": "Corporate credit settlement approved",
                "admin_override": True,
                "override_reason": "Approved corporate insurance credit letter #CORP-2026",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp.data["discharge_status"], "ADMIN_OVERRIDE")
        self.assertTrue(
            AuditLog.objects.filter(action="PATIENT_DISCHARGED_OVERRIDE").exists()
        )

    def test_self_registration_defaults_to_reception(self):
        self.client.credentials()
        resp = self.client.post(
            "/api/auth/register/",
            {
                "username": "new_staff_user",
                "email": "newstaff@medcorehims.demo",
                "full_name": "New Staff Member",
                "phone": "+91-9811112222",
                "password": "StrongPassword@123",
                "role": "ADMIN",  # Must be ignored and forced to RECEPTION
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertIn("access", resp.data)
        self.assertEqual(resp.data["user"]["role"], User.Role.RECEPTION)

    def test_google_oauth_signup_and_login(self):
        from unittest.mock import patch
        from django.test import override_settings

        self.client.credentials()
        mock_claims = {
            "iss": "https://accounts.google.com",
            "email": "google.user@gmail.com",
            "email_verified": True,
            "name": "Google Evaluator",
        }
        with override_settings(GOOGLE_CLIENT_ID="test-google-client-id"):
            with patch("apps.accounts.views.google_id_token.verify_oauth2_token", return_value=mock_claims):
                # First Google sign-in registers new user
                r1 = self.client.post(
                    "/api/auth/google/",
                    {"credential": "fake-google-jwt"},
                    format="json",
                )
                self.assertEqual(r1.status_code, status.HTTP_201_CREATED)
                self.assertTrue(r1.data["is_new_user"])
                self.assertEqual(r1.data["user"]["role"], User.Role.RECEPTION)
                self.assertIn("access", r1.data)

                # Second Google sign-in logs into existing user
                r2 = self.client.post(
                    "/api/auth/google/",
                    {"credential": "fake-google-jwt"},
                    format="json",
                )
                self.assertEqual(r2.status_code, status.HTTP_200_OK)
                self.assertFalse(r2.data["is_new_user"])
                self.assertEqual(r2.data["user"]["email"], "google.user@gmail.com")

from datetime import date, time, timedelta
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from apps.accounts.models import User
from apps.admissions.models import Admission
from apps.appointments.models import Appointment
from apps.beds.models import Bed, BedAllocation, Ward
from apps.billing.models import Bill, BillItem, Payment
from apps.billing.services import recalculate_bill_totals
from apps.consultations.models import Consultation, Prescription, PrescriptionItem
from apps.discharges.models import Discharge
from apps.doctors.models import Department, Doctor, DoctorAvailability
from apps.lab.models import LabTestOrder
from apps.patients.models import Patient


class Command(BaseCommand):
    help = "Idempotently seed realistic fictional demo data for MedCore HIMS."

    @transaction.atomic
    def handle(self, *args, **options):
        self.stdout.write("Seeding MedCore HIMS demo data...")
        today = timezone.localdate()

        # 1. Users for all 6 required roles
        users_spec = [
            ("admin", "admin@medcorehims.demo", "Dr. Vikram Rao", User.Role.ADMIN, "+91-9810000001", "Admin@123", True),
            ("reception", "reception@medcorehims.demo", "Anita Desai", User.Role.RECEPTION, "+91-9810000002", "Reception@123", False),
            ("dr_sharma", "sharma@medcorehims.demo", "Dr. Arjun Sharma", User.Role.DOCTOR, "+91-9810000003", "Doctor@123", False),
            ("dr_patel", "patel@medcorehims.demo", "Dr. Meera Patel", User.Role.DOCTOR, "+91-9810000004", "Doctor@123", False),
            ("nurse", "nurse@medcorehims.demo", "Priya Nair", User.Role.NURSE, "+91-9810000005", "Nurse@123", False),
            ("billing", "billing@medcorehims.demo", "Rohan Kulkarni", User.Role.BILLING, "+91-9810000006", "Billing@123", False),
            ("lab", "lab@medcorehims.demo", "Kiran Verma", User.Role.LAB, "+91-9810000007", "Lab@123", False),
        ]
        user_map = {}
        for username, email, full_name, role, phone, password, is_super in users_spec:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": email,
                    "full_name": full_name,
                    "role": role,
                    "phone": phone,
                    "is_staff": is_super,
                    "is_superuser": is_super,
                },
            )
            if created:
                user.set_password(password)
                user.save()
            user_map[username] = user

        # 2. Departments
        depts_spec = [
            ("Cardiology", "CARD", "Heart and vascular care unit"),
            ("General Medicine", "GENM", "Internal medicine and primary outpatient care"),
            ("Orthopedics", "ORTH", "Bone, joint, and trauma surgery"),
            ("Pediatrics", "PEDI", "Infant, child, and adolescent healthcare"),
            ("Neurology", "NEUR", "Brain, spine, and nervous system disorders"),
        ]
        dept_map = {}
        for name, code, desc in depts_spec:
            dept, _ = Department.objects.get_or_create(
                code=code,
                defaults={"name": name, "description": desc, "is_active": True},
            )
            dept_map[code] = dept

        # 3. Doctors + Weekly Availability (Mon-Sat 09:00-17:00)
        doctors_spec = [
            (
                "sharma@medcorehims.demo",
                user_map["dr_sharma"],
                "Dr. Arjun Sharma",
                "+91-9810000003",
                dept_map["CARD"],
                "Interventional Cardiology",
                "MD, DM (Cardiology)",
                14,
                Decimal("800.00"),
            ),
            (
                "patel@medcorehims.demo",
                user_map["dr_patel"],
                "Dr. Meera Patel",
                "+91-9810000004",
                dept_map["GENM"],
                "Internal Medicine",
                "MBBS, MD (General Medicine)",
                11,
                Decimal("500.00"),
            ),
            (
                "iyer@medcorehims.demo",
                None,
                "Dr. Karthik Iyer",
                "+91-9810000010",
                dept_map["ORTH"],
                "Joint Replacement & Trauma",
                "MS (Orthopedics)",
                16,
                Decimal("750.00"),
            ),
            (
                "kapoor@medcorehims.demo",
                None,
                "Dr. Neha Kapoor",
                "+91-9810000011",
                dept_map["PEDI"],
                "Neonatology & Pediatrics",
                "MD (Pediatrics)",
                9,
                Decimal("600.00"),
            ),
            (
                "khan@medcorehims.demo",
                None,
                "Dr. Farhan Khan",
                "+91-9810000012",
                dept_map["NEUR"],
                "Clinical Neurology",
                "DM (Neurology)",
                12,
                Decimal("900.00"),
            ),
        ]
        doctor_list = []
        for email, linked_user, full_name, phone, dept, spec, qual, exp, fee in doctors_spec:
            doc, _ = Doctor.objects.get_or_create(
                email=email,
                defaults={
                    "user": linked_user,
                    "full_name": full_name,
                    "phone": phone,
                    "department": dept,
                    "specialization": spec,
                    "qualification": qual,
                    "experience_years": exp,
                    "consultation_fee": fee,
                    "is_active": True,
                },
            )
            doctor_list.append(doc)
            # Ensure Mon-Sun (0..6) availability so bookings work any day of the week in demo!
            for day in range(7):
                DoctorAvailability.objects.get_or_create(
                    doctor=doc,
                    day_of_week=day,
                    start_time=time(9, 0),
                    defaults={
                        "end_time": time(17, 0),
                        "slot_duration_minutes": 30,
                        "is_active": True,
                    },
                )

        # 4. Fictional Patients (18 patients across recent months)
        patients_spec = [
            ("Aarav Mehta", date(1988, 4, 14), "MALE", "+91-9820100101", "O+", "Sunita Mehta", "+91-9820100901", 120),
            ("Sneha Joshi", date(1993, 9, 22), "FEMALE", "+91-9820100102", "A+", "Ramesh Joshi", "+91-9820100902", 95),
            ("Rajesh Kumar", date(1975, 1, 8), "MALE", "+91-9820100103", "B+", "Kavita Kumar", "+91-9820100903", 90),
            ("Pooja Nair", date(1990, 11, 30), "FEMALE", "+91-9820100104", "AB+", "Suresh Nair", "+91-9820100904", 75),
            ("Vikram Singh", date(1982, 6, 19), "MALE", "+91-9820100105", "O-", "Meena Singh", "+91-9820100905", 62),
            ("Ananya Roy", date(2016, 3, 5), "FEMALE", "+91-9820100106", "A-", "Subhash Roy", "+91-9820100906", 54),
            ("Mohammed Ali", date(1968, 12, 2), "MALE", "+91-9820100107", "B-", "Zoya Ali", "+91-9820100907", 45),
            ("Divya Krishnan", date(1995, 7, 17), "FEMALE", "+91-9820100108", "O+", "Lakshmi Krishnan", "+91-9820100908", 38),
            ("Sanjay Gupta", date(1979, 2, 25), "MALE", "+91-9820100109", "A+", "Reena Gupta", "+91-9820100909", 30),
            ("Kavya Reddy", date(1998, 5, 11), "FEMALE", "+91-9820100110", "B+", "Prakash Reddy", "+91-9820100910", 24),
            ("Nikhil Verma", date(1986, 8, 9), "MALE", "+91-9820100111", "AB-", "Alka Verma", "+91-9820100911", 18),
            ("Ritu Chatterjee", date(1972, 10, 27), "FEMALE", "+91-9820100112", "O+", "Dipak Chatterjee", "+91-9820100912", 14),
            ("Arjun Malhotra", date(2012, 1, 19), "MALE", "+91-9820100113", "A+", "Simran Malhotra", "+91-9820100913", 10),
            ("Deepika Bansal", date(1991, 4, 3), "FEMALE", "+91-9820100114", "B+", "Nitin Bansal", "+91-9820100914", 7),
            ("Harish Gowda", date(1963, 9, 15), "MALE", "+91-9820100115", "O-", "Suma Gowda", "+91-9820100915", 5),
            ("Meenakshi Sundaram", date(1984, 12, 21), "FEMALE", "+91-9820100116", "A+", "Sundaram R", "+91-9820100916", 3),
            ("Siddharth Rao", date(1996, 3, 28), "MALE", "+91-9820100117", "B+", "Prabha Rao", "+91-9820100917", 1),
            ("Tara Deshmukh", date(2001, 7, 6), "FEMALE", "+91-9820100118", "O+", "Milind Deshmukh", "+91-9820100918", 0),
        ]
        patient_list = []
        for idx, (name, dob, gender, phone, bg, ec_name, ec_phone, days_ago) in enumerate(patients_spec, start=1):
            p, _ = Patient.objects.get_or_create(
                phone=phone,
                defaults={
                    "full_name": name,
                    "date_of_birth": dob,
                    "gender": gender,
                    "email": f"patient{idx}@example.com",
                    "address": f"{100 + idx} Healthcare Avenue, Sector {idx % 9 + 1}, Bengaluru",
                    "blood_group": bg,
                    "emergency_contact_name": ec_name,
                    "emergency_contact_phone": ec_phone,
                    "registration_date": today - timedelta(days=days_ago),
                    "created_by": user_map["reception"],
                },
            )
            patient_list.append(p)

        # 5. Wards and Beds
        wards_spec = [
            ("General Ward A", Ward.WardType.GENERAL, "1st Floor", "General medical and post-op recovery beds", 6, Decimal("1200.00"), Bed.BedType.STANDARD),
            ("Semi-Private Wing", Ward.WardType.SEMI_PRIVATE, "2nd Floor", "Twin-sharing semi-private rooms", 4, Decimal("2500.00"), Bed.BedType.STANDARD),
            ("Intensive Care Unit (ICU)", Ward.WardType.ICU, "3rd Floor", "24/7 monitored critical care beds", 4, Decimal("6500.00"), Bed.BedType.ICU),
            ("Private Suites", Ward.WardType.PRIVATE, "4th Floor", "Single-occupancy deluxe inpatient rooms", 4, Decimal("4500.00"), Bed.BedType.STANDARD),
        ]
        all_beds = []
        for w_idx, (w_name, w_type, floor, desc, bed_count, charge, b_type) in enumerate(wards_spec, start=1):
            ward, _ = Ward.objects.get_or_create(
                name=w_name,
                defaults={
                    "ward_type": w_type,
                    "floor": floor,
                    "description": desc,
                    "is_active": True,
                },
            )
            prefix_letter = w_name[0].upper()
            for b_num in range(1, bed_count + 1):
                bed_no = f"{prefix_letter}-{w_idx}0{b_num}"
                bed, _ = Bed.objects.get_or_create(
                    ward=ward,
                    bed_number=bed_no,
                    defaults={
                        "room_number": f"R-{w_idx}0{(b_num + 1) // 2}",
                        "bed_type": b_type,
                        "daily_charge": charge,
                        "status": Bed.Status.AVAILABLE,
                    },
                )
                all_beds.append(bed)

        # Set one bed to CLEANING and one to MAINTENANCE for realistic ward display
        if len(all_beds) >= 18 and not BedAllocation.objects.filter(is_active=True).exists():
            all_beds[5].status = Bed.Status.CLEANING
            all_beds[5].save(update_fields=["status"])
            all_beds[9].status = Bed.Status.MAINTENANCE
            all_beds[9].save(update_fields=["status"])

        # 6. Appointments & Consultations (only seed if no appointments exist yet)
        if not Appointment.objects.exists():
            appt_specs = [
                # Past completed appointments (last 6 days)
                (patient_list[0], doctor_list[0], today - timedelta(days=5), time(9, 30), "Chest tightness on exertion", Appointment.Status.COMPLETED),
                (patient_list[1], doctor_list[1], today - timedelta(days=4), time(10, 0), "Persistent fever and fatigue", Appointment.Status.COMPLETED),
                (patient_list[2], doctor_list[0], today - timedelta(days=3), time(11, 0), "Hypertension follow-up", Appointment.Status.COMPLETED),
                (patient_list[3], doctor_list[2], today - timedelta(days=2), time(14, 0), "Right knee pain after fall", Appointment.Status.COMPLETED),
                (patient_list[5], doctor_list[3], today - timedelta(days=1), time(10, 30), "Pediatric immunization and checkup", Appointment.Status.COMPLETED),
                # Today's appointments
                (patient_list[6], doctor_list[0], today, time(9, 0), "Palpitations and ECG review", Appointment.Status.CHECKED_IN),
                (patient_list[7], doctor_list[1], today, time(9, 30), "Migraine and dizziness", Appointment.Status.CONFIRMED),
                (patient_list[8], doctor_list[0], today, time(10, 30), "Routine cardiac screening", Appointment.Status.BOOKED),
                (patient_list[9], doctor_list[1], today, time(11, 0), "Seasonal flu symptoms", Appointment.Status.CHECKED_IN),
                (patient_list[10], doctor_list[2], today, time(14, 30), "Lower back stiffness", Appointment.Status.BOOKED),
                # Upcoming
                (patient_list[11], doctor_list[4], today + timedelta(days=1), time(10, 0), "Numbness in fingers", Appointment.Status.CONFIRMED),
                (patient_list[12], doctor_list[3], today + timedelta(days=2), time(11, 30), "Allergic bronchitis", Appointment.Status.BOOKED),
            ]
            created_appts = []
            for p, d, a_date, t_slot, reason, st in appt_specs:
                appt = Appointment.objects.create(
                    patient=p,
                    doctor=d,
                    department=d.department,
                    appointment_date=a_date,
                    time_slot=t_slot,
                    reason=reason,
                    status=st,
                    checked_in_at=timezone.now() if st in (Appointment.Status.CHECKED_IN, Appointment.Status.COMPLETED) else None,
                    completed_at=timezone.now() if st == Appointment.Status.COMPLETED else None,
                    created_by=user_map["reception"],
                )
                created_appts.append(appt)

            # Consultations + Prescriptions for completed appointments
            c1 = Consultation.objects.create(
                patient=created_appts[0].patient,
                doctor=created_appts[0].doctor,
                appointment=created_appts[0],
                symptoms="Mild chest discomfort during brisk walking, BP 148/92",
                diagnosis="Stage 1 Essential Hypertension",
                clinical_notes="Advised ECG, lipid profile, and salt-restricted diet.",
                treatment_advice="Daily 30 min moderate walk, monitor BP twice weekly.",
                follow_up_date=today + timedelta(days=14),
            )
            p1 = Prescription.objects.create(consultation=c1, notes="Take after morning meal")
            PrescriptionItem.objects.create(
                prescription=p1,
                medicine_name="Amlodipine",
                dosage="5 mg",
                frequency="Once daily",
                duration="30 days",
                instructions="Take at 8 AM with water",
            )
            PrescriptionItem.objects.create(
                prescription=p1,
                medicine_name="Atorvastatin",
                dosage="10 mg",
                frequency="Once daily at night",
                duration="30 days",
                instructions="After dinner",
            )

            c2 = Consultation.objects.create(
                patient=created_appts[1].patient,
                doctor=created_appts[1].doctor,
                appointment=created_appts[1],
                symptoms="Low-grade fever for 3 days, body ache",
                diagnosis="Acute Viral Pyrexia",
                clinical_notes="Hydration adequate, throat mildly congested.",
                treatment_advice="Rest and oral hydration.",
                follow_up_date=today + timedelta(days=5),
            )
            p2 = Prescription.objects.create(consultation=c2, notes="SOS for fever > 100F")
            PrescriptionItem.objects.create(
                prescription=p2,
                medicine_name="Paracetamol",
                dosage="650 mg",
                frequency="Every 8 hours PRN",
                duration="5 days",
                instructions="After food",
            )

            # Lab Orders
            LabTestOrder.objects.create(
                patient=patient_list[0],
                doctor=doctor_list[0],
                consultation=c1,
                test_name="Lipid Profile & Troponin-I",
                test_category="Biochemistry",
                priority=LabTestOrder.Priority.URGENT,
                status=LabTestOrder.Status.COMPLETED,
                result_summary="LDL: 138 mg/dL (Borderline High), Troponin-I: Negative",
                result_notes="No acute myocardial injury detected.",
                updated_by=user_map["lab"],
            )
            LabTestOrder.objects.create(
                patient=patient_list[1],
                doctor=doctor_list[1],
                consultation=c2,
                test_name="Complete Blood Count (CBC)",
                test_category="Hematology",
                priority=LabTestOrder.Priority.ROUTINE,
                status=LabTestOrder.Status.IN_PROGRESS,
                updated_by=user_map["lab"],
            )
            LabTestOrder.objects.create(
                patient=patient_list[6],
                doctor=doctor_list[0],
                test_name="12-Lead ECG & Serum Electrolytes",
                test_category="Cardiology / Biochemistry",
                priority=LabTestOrder.Priority.STAT,
                status=LabTestOrder.Status.ORDERED,
                updated_by=user_map["dr_sharma"],
            )

        # 7. IPD Admissions, Bed Allocations, Bills, Payments, and Discharges
        if not Admission.objects.exists():
            # Active Admission 1 (Occupied ICU bed + Partially Paid Bill)
            adm1 = Admission.objects.create(
                patient=patient_list[2],
                attending_doctor=doctor_list[0],
                department=doctor_list[0].department,
                admission_date=timezone.now() - timedelta(days=2),
                reason="Unstable angina requiring continuous cardiac telemetry",
                notes="Admitted to ICU for 48-hour observation.",
                nursing_notes="Vitals stable. BP 130/84, HR 76 bpm, SpO2 98% on room air.",
                status=Admission.Status.ADMITTED,
                admitted_by=user_map["dr_sharma"],
            )
            icu_bed = all_beds[10]  # ICU bed
            BedAllocation.objects.create(
                admission=adm1,
                bed=icu_bed,
                is_active=True,
                allocated_by=user_map["nurse"],
                notes="Telemetry bed assigned",
            )
            icu_bed.status = Bed.Status.OCCUPIED
            icu_bed.save(update_fields=["status"])

            bill1 = Bill.objects.create(
                patient=adm1.patient,
                admission=adm1,
                discount=Decimal("500.00"),
                tax=Decimal("450.00"),
                created_by=user_map["billing"],
            )
            BillItem.objects.create(bill=bill1, category=BillItem.Category.ROOM_BED, description="ICU Bed Charges (2 days)", quantity=2, unit_price=Decimal("6500.00"))
            BillItem.objects.create(bill=bill1, category=BillItem.Category.CONSULTATION, description="Cardiology Specialist Rounds", quantity=2, unit_price=Decimal("800.00"))
            BillItem.objects.create(bill=bill1, category=BillItem.Category.LABORATORY, description="Cardiac Biomarkers Panel", quantity=1, unit_price=Decimal("2400.00"))
            Payment.objects.create(
                bill=bill1,
                amount=Decimal("10000.00"),
                payment_mode=Payment.Mode.CARD,
                transaction_reference="TXN-CARD-88412",
                received_by=user_map["billing"],
            )
            recalculate_bill_totals(bill1)

            # Active Admission 2 (Occupied General Ward bed + Unpaid Bill)
            adm2 = Admission.objects.create(
                patient=patient_list[4],
                attending_doctor=doctor_list[1],
                department=doctor_list[1].department,
                admission_date=timezone.now() - timedelta(days=1),
                reason="Acute gastroenteritis with dehydration",
                notes="IV fluids initiated.",
                nursing_notes="IV normal saline ongoing, urine output adequate.",
                status=Admission.Status.ADMITTED,
                admitted_by=user_map["dr_patel"],
            )
            gen_bed = all_beds[0]
            BedAllocation.objects.create(
                admission=adm2,
                bed=gen_bed,
                is_active=True,
                allocated_by=user_map["nurse"],
            )
            gen_bed.status = Bed.Status.OCCUPIED
            gen_bed.save(update_fields=["status"])

            bill2 = Bill.objects.create(
                patient=adm2.patient,
                admission=adm2,
                created_by=user_map["billing"],
            )
            BillItem.objects.create(bill=bill2, category=BillItem.Category.ROOM_BED, description="General Ward Bed (1 day)", quantity=1, unit_price=Decimal("1200.00"))
            BillItem.objects.create(bill=bill2, category=BillItem.Category.PHARMACY, description="IV Fluids & Antiemetics", quantity=1, unit_price=Decimal("1450.00"))
            recalculate_bill_totals(bill2)

            # Active Admission 3 (NO bed yet — ready for reviewer to allocate bed or test!)
            Admission.objects.create(
                patient=patient_list[14],
                attending_doctor=doctor_list[2],
                department=doctor_list[2].department,
                admission_date=timezone.now() - timedelta(hours=3),
                reason="Pre-operative admission for arthroscopic knee repair",
                notes="Awaiting Semi-Private bed allocation.",
                status=Admission.Status.ADMITTED,
                admitted_by=user_map["reception"],
            )

            # Historical Discharged Admission (Paid + Discharged + Bed Released)
            adm_past = Admission.objects.create(
                patient=patient_list[3],
                attending_doctor=doctor_list[2],
                department=doctor_list[2].department,
                admission_date=timezone.now() - timedelta(days=12),
                reason="Ankle ligament reconstruction",
                notes="Post-op recovery uneventful.",
                status=Admission.Status.DISCHARGED,
                admitted_by=user_map["reception"],
            )
            past_bed = all_beds[6]
            BedAllocation.objects.create(
                admission=adm_past,
                bed=past_bed,
                allocated_at=timezone.now() - timedelta(days=12),
                released_at=timezone.now() - timedelta(days=9),
                is_active=False,
                allocated_by=user_map["nurse"],
                released_by=user_map["billing"],
            )
            bill_past = Bill.objects.create(
                patient=adm_past.patient,
                admission=adm_past,
                bill_date=today - timedelta(days=9),
                created_by=user_map["billing"],
            )
            BillItem.objects.create(bill=bill_past, category=BillItem.Category.ROOM_BED, description="Semi-Private Wing (3 days)", quantity=3, unit_price=Decimal("2500.00"))
            BillItem.objects.create(bill=bill_past, category=BillItem.Category.PROCEDURE, description="Ankle Ligament Repair", quantity=1, unit_price=Decimal("18500.00"))
            Payment.objects.create(
                bill=bill_past,
                amount=Decimal("26000.00"),
                payment_mode=Payment.Mode.UPI,
                transaction_reference="UPI-9940217",
                payment_date=timezone.now() - timedelta(days=9),
                received_by=user_map["billing"],
            )
            recalculate_bill_totals(bill_past)
            Discharge.objects.create(
                patient=adm_past.patient,
                admission=adm_past,
                discharge_date=timezone.now() - timedelta(days=9),
                final_diagnosis="Right ankle lateral ligament tear - repaired",
                discharge_summary="Surgical repair completed without complication. Mobilized with walking boot.",
                medication_advice="Tab. Ibuprofen 400mg BD for 5 days, Calcium + Vit D3 OD.",
                follow_up_instructions="Orthopedic suture review in 10 days.",
                discharge_status=Discharge.Status.COMPLETED,
                discharged_by=user_map["billing"],
            )

            # Additional OPD Paid Bill (for revenue chart history)
            opd_bill = Bill.objects.create(
                patient=patient_list[0],
                bill_date=today - timedelta(days=35),
                created_by=user_map["billing"],
            )
            BillItem.objects.create(bill=opd_bill, category=BillItem.Category.CONSULTATION, description="OPD Cardiology Consultation", quantity=1, unit_price=Decimal("800.00"))
            BillItem.objects.create(bill=opd_bill, category=BillItem.Category.LABORATORY, description="Baseline Blood Panel", quantity=1, unit_price=Decimal("1800.00"))
            Payment.objects.create(
                bill=opd_bill,
                amount=Decimal("2600.00"),
                payment_mode=Payment.Mode.CASH,
                payment_date=timezone.now() - timedelta(days=35),
                received_by=user_map["billing"],
            )
            recalculate_bill_totals(opd_bill)

        self.stdout.write(self.style.SUCCESS("Demo data seeded successfully."))

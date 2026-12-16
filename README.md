# MedCore HIMS — Hospital Information Management System

> **Disclaimer**: This application is an evaluation MVP built with fictional patient data only. It is not a certified production clinical or medical-device system.

## 1. Project Overview

**MedCore HIMS** is a full-stack, role-based Hospital Information Management System designed to manage the complete patient lifecycle end-to-end with persistent PostgreSQL data and Django REST APIs:

```
Patient Registration (UHID) → OPD Appointment Booking → Doctor Consultation & Prescription
→ IPD Admission → Atomic Bed Allocation → Itemized Billing → Payment Collection
→ Balance-Gated Discharge → Atomic Bed Release
```

---

## 2. Features

- **JWT Authentication & Role-Based Access Control (RBAC)**: 6 strictly enforced backend roles (`ADMIN`, `RECEPTION`, `DOCTOR`, `NURSE`, `BILLING`, `LAB`) with token refresh, token blacklisting on logout, and audit logging.
- **Interactive Operations Dashboard**: Real-time PostgreSQL KPIs (patients, today's appointments, active admissions, bed occupancy, pending dues, revenue), date range filters, 4 Recharts visualizations, and live activity tables.
- **Patient Management**: Auto-generated unique UHID (`UHID-YYYY-XXXX`), demographics, search & filters, pagination, and a tabbed Patient Profile displaying full appointment, consultation, admission, billing, payment, discharge, and lab history.
- **Doctor & Department Management**: Department catalog, doctor profiles, consultation fees, active/inactive toggles, and weekly recurring availability schedules with dynamic slot generation.
- **OPD Appointments**: Slot-validated booking preventing double-booking and unavailable slots, status transitions (`BOOKED → CONFIRMED → CHECKED_IN → COMPLETED / CANCELLED`).
- **Clinical Consultations & Prescriptions**: Symptoms, diagnosis, clinical notes, structured prescription items, printable Rx, and automatic appointment completion.
- **IPD Admissions & Nursing Notes**: Inpatient admission linked to attending doctor & department, duplicate active-admission prevention, and permitted nursing note updates.
- **Ward & Bed Management**: Visual color-coded bed grid (`AVAILABLE`, `OCCUPIED`, `CLEANING`, `MAINTENANCE`) with atomic `SELECT FOR UPDATE` allocation and release.
- **Itemized Billing & Payments**: Decimal-safe subtotal, discount, tax, grand total, paid, and outstanding balance calculation, overpayment prevention, multiple payment modes (`CASH`, `CARD`, `UPI`, `BANK_TRANSFER`), and printable invoices.
- **Payment-Gated Discharge**: Pre-discharge financial clearance check blocking discharge when `outstanding_balance > 0`, optional Admin-only override requiring a mandatory reason and audit log, and atomic bed release to `AVAILABLE`.
- **Laboratory Worklist**: Lab test ordering and status/result updates (`ORDERED → SAMPLE_COLLECTED → IN_PROGRESS → COMPLETED`).
- **Clinical & Financial Reports**: 8 live reports with search, date filters, and CSV export.
- **Swagger / OpenAPI Documentation**: Interactive API docs at `/api/docs/`.

---

## 3. Technology Stack

- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, shadcn/ui (Radix UI primitives), React Router DOM, Axios, React Hook Form, Zod, TanStack Query, Recharts, Lucide Icons, Sonner.
- **Backend**: Python 3.12, Django 5.1, Django REST Framework, Simple JWT (with token blacklist), Django CORS Headers, Django Filter, drf-spectacular, WhiteNoise, Gunicorn.
- **Database**: PostgreSQL 16 (via `psycopg2-binary` and `dj-database-url`).

---

## 4. Architecture

- **Backend**: Modular Django apps (`accounts`, `patients`, `doctors`, `appointments`, `consultations`, `admissions`, `beds`, `billing`, `discharges`, `lab`, `dashboard`) separating models, serializers, permissions, service functions (`transaction.atomic()`), and views.
- **Frontend**: Typed Axios client with automatic JWT access-token refresh queue, React Context auth state, protected role-aware routes, and TanStack Query cache invalidation after mutations.

---

## 5. Folder Structure

```
hims/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   ├── layout/
│   │   │   └── common/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── context/
│   │   ├── schemas/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   ├── vercel.json
│   └── package.json
├── backend/
│   ├── config/
│   ├── apps/
│   │   ├── accounts/
│   │   ├── patients/
│   │   ├── doctors/
│   │   ├── appointments/
│   │   ├── consultations/
│   │   ├── admissions/
│   │   ├── beds/
│   │   ├── billing/
│   │   ├── discharges/
│   │   ├── lab/
│   │   └── dashboard/
│   ├── tests/
│   ├── requirements.txt
│   ├── manage.py
│   ├── Procfile
│   ├── render.yaml
│   └── .env.example
├── README.md
└── .gitignore
```

---

## 6. Database Design

Core PostgreSQL models & constraints:
- `User` & `AuditLog` (`accounts`)
- `Patient` (`patients`) — unique `uhid`
- `Department`, `Doctor`, `DoctorAvailability` (`doctors`) — unique `(doctor, day_of_week, start_time)`
- `Appointment` (`appointments`) — partial unique constraint `unique_active_doctor_slot` on `(doctor, appointment_date, time_slot)` where `status != 'CANCELLED'`
- `Consultation`, `Prescription`, `PrescriptionItem` (`consultations`)
- `LabTestOrder` (`lab`)
- `Admission` (`admissions`) — partial unique constraint `unique_active_admission_per_patient` where `status = 'ADMITTED'`
- `Ward`, `Bed`, `BedAllocation` (`beds`) — unique `(ward, bed_number)` and partial unique constraints ensuring at most one active allocation per bed and per admission
- `Bill`, `BillItem`, `Payment` (`billing`) — `Decimal` precision for all financial totals
- `Discharge` (`discharges`) — `OneToOneField` to `Admission`

---

## 7. Installation Instructions

### Prerequisites
- Python 3.12+
- Node.js 20+ & npm
- PostgreSQL 15+

### Clone Repository
```bash
git clone <your-repo-url>
cd hims
```

---

## 8. Environment Variables

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env`:
```env
SECRET_KEY=replace-with-a-long-random-secret-key
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/hims_db
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CSRF_TRUSTED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
JWT_ACCESS_TOKEN_LIFETIME_MINUTES=60
JWT_REFRESH_TOKEN_LIFETIME_DAYS=7
```

### Frontend (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api
VITE_APP_NAME=MedCore HIMS
```

---

## 9. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

Ensure PostgreSQL database `hims_db` exists:
```sql
CREATE DATABASE hims_db;
```

---

## 10. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://127.0.0.1:5173`.

---

## 11. Database Migrations

```bash
cd backend
python manage.py migrate
```

---

## 12. Demo Seed Instructions

Run the idempotent seed management command (safe to run multiple times):
```bash
cd backend
python manage.py seed_demo_data
```

Start the backend server:
```bash
python manage.py runserver 8000
```

---

## 13. API Documentation

- **Health Check**: `GET /api/health/`
- **OpenAPI Schema**: `GET /api/schema/`
- **Swagger UI**: `GET /api/docs/`

Key REST groups:
- `/api/auth/` (`login/`, `register/`, `google/`, `google/config/`, `refresh/`, `logout/`, `me/`, `users/`, `audit-logs/`)
- `/api/patients/` (`{id}/history/`)
- `/api/doctors/` (`departments/`, `{id}/availability/`, `{id}/toggle-active/`)
- `/api/appointments/` (`{id}/confirm/`, `{id}/check-in/`, `{id}/complete/`, `{id}/cancel/`)
- `/api/consultations/`
- `/api/admissions/` (`{id}/nursing-notes/`)
- `/api/wards/` and `/api/beds/` (`allocate/`, `{id}/release/`)
- `/api/bills/` (`{id}/items/`) and `/api/payments/`
- `/api/discharges/` (`preview/`)
- `/api/lab/`
- `/api/dashboard/` (`stats/`, `appointments/`, `revenue/`)
- `/api/reports/{report_type}/` (`?export=csv`)

---

## 14. Demo Login Credentials

| Role | Username | Password | Scope |
|------|----------|----------|-------|
| **ADMIN** | `admin` | `Admin@123` | Full system access, staff management, audit logs, discharge override |
| **RECEPTION** | `reception` | `Reception@123` | Patient registration, OPD appointment booking & check-in |
| **DOCTOR** | `dr_sharma` | `Doctor@123` | Consultations, prescriptions, lab orders, IPD admissions |
| **DOCTOR** | `dr_patel` | `Doctor@123` | Consultations, prescriptions, lab orders, IPD admissions |
| **NURSE** | `nurse` | `Nurse@123` | Admissions view, nursing notes, bed allocation & release |
| **BILLING** | `billing` | `Billing@123` | Itemized bills, payments, financial clearance & discharge |
| **LAB** | `lab` | `Lab@123` | Laboratory test worklist & test result updates |

---

## 15. Testing Instructions

Run the automated Django REST & PostgreSQL test suite:
```bash
cd backend
python manage.py test -v 2
```

Tests verify:
- Valid and invalid JWT login credentials
- Backend RBAC enforcement across all roles
- Unique UHID generation
- Appointment booking, unavailable slot rejection, and duplicate slot prevention
- Consultation & prescription creation + auto-completion
- IPD admission & duplicate active admission prevention
- Atomic bed allocation & occupied bed prevention
- Decimal billing calculations, partial payments, and overpayment rejection
- Discharge blocked when outstanding balance > 0 & unauthorized override rejection
- Successful discharge after full payment releasing bed back to `AVAILABLE`
- Admin balance override creating a persistent `AuditLog`

---

## 16. Deployment Instructions

### Backend + PostgreSQL (Render / Railway)
1. Provision a managed PostgreSQL instance and obtain `DATABASE_URL`.
2. Deploy `backend/` using `backend/render.yaml` or `backend/Procfile`:
   - Build command: `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`
   - Start command: `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 3 --timeout 120`
3. Set environment variables: `SECRET_KEY`, `DEBUG=False`, `ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`.
4. Run `python manage.py seed_demo_data` via the platform shell once after deployment.
5. Verify `GET https://<your-api-domain>/api/health/` returns `{"status": "ok"}`.

### Frontend (Vercel)
1. Import the repository into Vercel and set **Root Directory** to `frontend`.
2. `frontend/vercel.json` is pre-configured with SPA rewrites.
3. Set environment variable `VITE_API_BASE_URL=https://<your-api-domain>/api`.
4. Deploy and verify login + end-to-end workflow.

---

## 17. Walkthrough Recording Guide (3–5 Minutes)

1. Open the login page and demonstrate JWT authentication with demo credentials.
2. **Reception** (`reception`): Register a new patient (auto-UHID), book an OPD appointment, check in the patient.
3. **Doctor** (`dr_sharma`): Open the appointment, record consultation & prescription, admit the patient to IPD.
4. **Nurse** (`nurse`): Open Wards & Beds grid, allocate an `AVAILABLE` bed to the admission, update nursing notes.
5. **Billing** (`billing`): Generate an itemized bill, record partial payment, attempt discharge (show blocked balance error), pay remaining balance.
6. **Discharge**: Complete final discharge and verify the bed automatically returns to `AVAILABLE`.

---

## 18. Known Limitations

- Evaluation MVP using fictional seeded clinical data; not certified for live clinical/HIPAA/HL7 production environments.
- Payment recording simulates modes (`CASH`, `CARD`, `UPI`, `BANK_TRANSFER`) without live payment gateway webhooks.
- Room/bed daily charges are added explicitly as bill items rather than accrued via a nightly cron daemon.

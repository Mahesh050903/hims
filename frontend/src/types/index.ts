export type UserRole = "ADMIN" | "RECEPTION" | "DOCTOR" | "NURSE" | "BILLING" | "LAB";

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone: string;
  is_active: boolean;
  doctor_id: number | null;
  created_at: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Patient {
  id: number;
  uhid: string;
  full_name: string;
  date_of_birth: string | null;
  age: number | null;
  computed_age: number | null;
  gender: "MALE" | "FEMALE" | "OTHER";
  phone: string;
  email: string;
  address: string;
  blood_group: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  registration_date: string;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: number;
  name: string;
  code: string;
  description: string;
  is_active: boolean;
  doctor_count: number;
}

export interface DoctorAvailability {
  id: number;
  doctor: number;
  day_of_week: number;
  day_name: string;
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  is_active: boolean;
}

export interface Doctor {
  id: number;
  doctor_id: string;
  user: number | null;
  full_name: string;
  email: string;
  phone: string;
  department: number;
  department_name: string;
  specialization: string;
  qualification: string;
  experience_years: number;
  consultation_fee: number;
  is_active: boolean;
  availabilities: DoctorAvailability[];
  available_days: string[];
  created_at: string;
}

export interface TimeSlot {
  time: string;
  is_available: boolean;
  is_booked: boolean;
}

export type AppointmentStatus = "BOOKED" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "CANCELLED";

export interface Appointment {
  id: number;
  appointment_number: string;
  patient: number;
  patient_name: string;
  patient_uhid: string;
  doctor: number;
  doctor_name: string;
  doctor_specialization: string;
  department: number;
  department_name: string;
  appointment_date: string;
  time_slot: string;
  reason: string;
  notes: string;
  status: AppointmentStatus;
  checked_in_at: string | null;
  completed_at: string | null;
  has_consultation: boolean;
  created_at: string;
}

export interface PrescriptionItem {
  id?: number;
  medicine_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface Prescription {
  id: number;
  notes: string;
  items: PrescriptionItem[];
  created_at: string;
}

export interface Consultation {
  id: number;
  patient: number;
  patient_name: string;
  patient_uhid: string;
  doctor: number;
  doctor_name: string;
  appointment: number;
  appointment_number: string;
  appointment_status: AppointmentStatus;
  visit_date: string;
  symptoms: string;
  diagnosis: string;
  clinical_notes: string;
  treatment_advice: string;
  follow_up_date: string | null;
  prescription: Prescription | null;
  created_at: string;
}

export interface Ward {
  id: number;
  ward_code: string;
  name: string;
  ward_type: string;
  floor: string;
  description: string;
  is_active: boolean;
  total_beds: number;
  available_beds: number;
  occupied_beds: number;
}

export type BedStatus = "AVAILABLE" | "OCCUPIED" | "CLEANING" | "MAINTENANCE";

export interface Bed {
  id: number;
  bed_code: string;
  bed_number: string;
  ward: number;
  ward_name: string;
  ward_type: string;
  floor: string;
  room_number: string;
  bed_type: string;
  daily_charge: number;
  status: BedStatus;
  current_occupant: {
    allocation_id: number;
    admission_id: number;
    admission_number: string;
    patient_id: number;
    patient_name: string;
    patient_uhid: string;
    allocated_at: string;
  } | null;
}

export type AdmissionStatus = "ADMITTED" | "DISCHARGED" | "CANCELLED";

export interface Admission {
  id: number;
  admission_number: string;
  patient: number;
  patient_name: string;
  patient_uhid: string;
  attending_doctor: number;
  doctor_name: string;
  department: number;
  department_name: string;
  admission_date: string;
  reason: string;
  notes: string;
  nursing_notes: string;
  status: AdmissionStatus;
  current_bed: {
    allocation_id: number;
    bed_id: number;
    bed_number: string;
    room_number: string;
    ward_id: number;
    ward_name: string;
    daily_charge: number;
    allocated_at: string;
  } | null;
  created_at: string;
}

export type BillCategory =
  | "CONSULTATION"
  | "ROOM_BED"
  | "PROCEDURE"
  | "LABORATORY"
  | "PHARMACY"
  | "OTHER";

export interface BillItem {
  id: number;
  bill: number;
  category: BillCategory;
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export type PaymentMode = "CASH" | "CARD" | "UPI" | "BANK_TRANSFER";

export interface Payment {
  id: number;
  payment_number: string;
  bill: number;
  bill_number: string;
  patient_name: string;
  amount: number;
  payment_mode: PaymentMode;
  transaction_reference: string;
  payment_date: string;
  notes: string;
  received_by_name: string;
}

export interface Bill {
  id: number;
  bill_number: string;
  patient: number;
  patient_name: string;
  patient_uhid: string;
  admission: number | null;
  admission_number: string | null;
  appointment: number | null;
  bill_date: string;
  subtotal: number;
  discount: number;
  tax: number;
  grand_total: number;
  total_paid: number;
  outstanding_balance: number;
  payment_status: "UNPAID" | "PARTIALLY_PAID" | "PAID";
  notes: string;
  items: BillItem[];
  payments: Payment[];
  created_at: string;
}

export interface Discharge {
  id: number;
  discharge_number: string;
  patient: number;
  patient_name: string;
  patient_uhid: string;
  admission: number;
  admission_number: string;
  discharge_date: string;
  final_diagnosis: string;
  discharge_summary: string;
  medication_advice: string;
  follow_up_instructions: string;
  discharge_status: "COMPLETED" | "ADMIN_OVERRIDE";
  override_reason: string;
  discharged_by_name: string;
}

export interface LabTestOrder {
  id: number;
  order_number: string;
  patient: number;
  patient_name: string;
  patient_uhid: string;
  doctor: number;
  doctor_name: string;
  consultation: number | null;
  admission: number | null;
  test_name: string;
  test_category: string;
  priority: "ROUTINE" | "URGENT" | "STAT";
  status: "ORDERED" | "SAMPLE_COLLECTED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  result_summary: string;
  result_notes: string;
  ordered_at: string;
  completed_at: string | null;
  updated_by_name: string;
}

export interface DashboardStatsResponse {
  summary: {
    total_patients: number;
    todays_appointments: number;
    active_admissions: number;
    occupied_beds: number;
    available_beds: number;
    cleaning_beds: number;
    maintenance_beds: number;
    total_beds: number;
    pending_payments: number;
    pending_bills_count: number;
    total_revenue: number;
    pending_lab_orders: number;
  };
  charts: {
    weekly_appointments: { date: string; label: string; total: number; completed: number; cancelled: number }[];
    monthly_registrations: { month: string; label: string; count: number }[];
    revenue_overview: { month: string; label: string; revenue: number }[];
    bed_occupancy_by_ward: {
      id: number;
      name: string;
      ward_type: string;
      available: number;
      occupied: number;
      cleaning: number;
      maintenance: number;
    }[];
    bed_status_breakdown: { name: string; value: number }[];
  };
  tables: {
    todays_appointments: Appointment[];
    recent_patients: Patient[];
    recent_admissions: Admission[];
    pending_payments: Bill[];
  };
}

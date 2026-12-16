import { z } from "zod";

export const loginSchema = z.object({
  username: z.string().min(1, "Username or email is required"),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z
  .object({
    full_name: z.string().min(2, "Full name must be at least 2 characters"),
    username: z
      .string()
      .min(3, "Username must be at least 3 characters")
      .regex(/^[a-zA-Z0-9_.-]+$/, "Only letters, numbers, underscores, dots, and hyphens allowed"),
    email: z.string().email("Valid email address is required"),
    phone: z.string().optional(),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirm_password: z.string().min(8, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

export const patientSchema = z
  .object({
    full_name: z.string().min(2, "Full name must be at least 2 characters"),
    date_of_birth: z.string().optional(),
    age: z.preprocess(
      (v) => (v === "" || v === undefined || v === null ? undefined : Number(v)),
      z.number().min(0).max(130).optional()
    ),
    gender: z.enum(["MALE", "FEMALE", "OTHER"]),
    phone: z.string().min(7, "Valid phone number is required"),
    email: z.string().email("Invalid email address").optional().or(z.literal("")),
    address: z.string().optional(),
    blood_group: z.string().optional(),
    emergency_contact_name: z.string().optional(),
    emergency_contact_phone: z.string().optional(),
  })
  .refine((data) => Boolean(data.date_of_birth) || data.age !== undefined, {
    message: "Provide either Date of Birth or Age",
    path: ["date_of_birth"],
  });

export const doctorSchema = z.object({
  full_name: z.string().min(2, "Doctor name is required"),
  email: z.string().email("Valid email is required"),
  phone: z.string().min(7, "Phone number is required"),
  department: z.coerce.number().min(1, "Select a department"),
  specialization: z.string().min(2, "Specialization is required"),
  qualification: z.string().min(2, "Qualification is required"),
  experience_years: z.coerce.number().min(0).max(70),
  consultation_fee: z.coerce.number().min(0),
});

export const appointmentSchema = z.object({
  patient: z.coerce.number().min(1, "Select a patient"),
  doctor: z.coerce.number().min(1, "Select a doctor"),
  department: z.coerce.number().min(1, "Select a department"),
  appointment_date: z.string().min(1, "Date is required"),
  time_slot: z.string().min(1, "Select an available time slot"),
  reason: z.string().min(3, "Reason for visit is required"),
  notes: z.string().optional(),
});

export const admissionSchema = z.object({
  patient: z.coerce.number().min(1, "Select a patient"),
  attending_doctor: z.coerce.number().min(1, "Select an attending doctor"),
  reason: z.string().min(3, "Admission reason is required"),
  notes: z.string().optional(),
});

export const paymentSchema = z.object({
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  payment_mode: z.enum(["CASH", "CARD", "UPI", "BANK_TRANSFER"]),
  transaction_reference: z.string().optional(),
  notes: z.string().optional(),
});

export const dischargeSchema = z.object({
  final_diagnosis: z.string().min(2, "Final diagnosis is required"),
  discharge_summary: z.string().min(5, "Discharge summary is required"),
  medication_advice: z.string().optional(),
  follow_up_instructions: z.string().optional(),
  admin_override: z.boolean().optional(),
  override_reason: z.string().optional(),
});

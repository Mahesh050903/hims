import api from "./api";
import {
  Admission,
  Appointment,
  Bed,
  Bill,
  Consultation,
  DashboardStatsResponse,
  Department,
  Discharge,
  Doctor,
  LabTestOrder,
  PaginatedResponse,
  Patient,
  Payment,
  TimeSlot,
  User,
  Ward,
} from "@/types";

export const authApi = {
  login: async (username: string, password: string) => {
    const { data } = await api.post<{ access: string; refresh: string; user: User }>("/auth/login/", {
      username,
      password,
    });
    return data;
  },
  register: async (payload: {
    username: string;
    email: string;
    full_name: string;
    phone?: string;
    password: string;
  }) => {
    const { data } = await api.post<{ access: string; refresh: string; user: User }>(
      "/auth/register/",
      payload
    );
    return data;
  },
  googleAuth: async (credential: string) => {
    const { data } = await api.post<{
      access: string;
      refresh: string;
      user: User;
      is_new_user?: boolean;
    }>("/auth/google/", { credential });
    return data;
  },
  googleConfig: async () => {
    const { data } = await api.get<{ enabled: boolean; client_id: string }>("/auth/google/config/");
    return data;
  },
  logout: async (refresh: string) => {
    const { data } = await api.post("/auth/logout/", { refresh });
    return data;
  },
  me: async () => {
    const { data } = await api.get<User>("/auth/me/");
    return data;
  },
  listUsers: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<User>>("/auth/users/", { params });
    return data;
  },
  createUser: async (payload: Record<string, unknown>) => {
    const { data } = await api.post<User>("/auth/users/", payload);
    return data;
  },
  listAuditLogs: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Record<string, unknown>>>("/auth/audit-logs/", { params });
    return data;
  },
};

export const patientsApi = {
  list: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Patient>>("/patients/", { params });
    return data;
  },
  get: async (id: number) => {
    const { data } = await api.get<Patient>(`/patients/${id}/`);
    return data;
  },
  create: async (payload: Partial<Patient>) => {
    const { data } = await api.post<Patient>("/patients/", payload);
    return data;
  },
  update: async (id: number, payload: Partial<Patient>) => {
    const { data } = await api.patch<Patient>(`/patients/${id}/`, payload);
    return data;
  },
  history: async (id: number) => {
    const { data } = await api.get<{
      patient: Patient;
      appointments: Appointment[];
      consultations: Consultation[];
      admissions: Admission[];
      bills: Bill[];
      payments: Payment[];
      discharges: Discharge[];
      lab_orders: LabTestOrder[];
    }>(`/patients/${id}/history/`);
    return data;
  },
};

export const doctorsApi = {
  list: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Doctor>>("/doctors/", { params });
    return data;
  },
  get: async (id: number) => {
    const { data } = await api.get<Doctor>(`/doctors/${id}/`);
    return data;
  },
  create: async (payload: Partial<Doctor>) => {
    const { data } = await api.post<Doctor>("/doctors/", payload);
    return data;
  },
  update: async (id: number, payload: Partial<Doctor>) => {
    const { data } = await api.patch<Doctor>(`/doctors/${id}/`, payload);
    return data;
  },
  toggleActive: async (id: number) => {
    const { data } = await api.post<Doctor>(`/doctors/${id}/toggle-active/`);
    return data;
  },
  availability: async (id: number, date?: string) => {
    const { data } = await api.get<{
      doctor_id: number;
      doctor_name: string;
      is_active: boolean;
      availabilities: Doctor["availabilities"];
      slots: TimeSlot[] | null;
    }>(`/doctors/${id}/availability/`, { params: date ? { date } : undefined });
    return data;
  },
  listDepartments: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Department>>("/doctors/departments/", { params });
    return data;
  },
  createDepartment: async (payload: Partial<Department>) => {
    const { data } = await api.post<Department>("/doctors/departments/", payload);
    return data;
  },
};

export const appointmentsApi = {
  list: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Appointment>>("/appointments/", { params });
    return data;
  },
  create: async (payload: Partial<Appointment>) => {
    const { data } = await api.post<Appointment>("/appointments/", payload);
    return data;
  },
  update: async (id: number, payload: Partial<Appointment>) => {
    const { data } = await api.patch<Appointment>(`/appointments/${id}/`, payload);
    return data;
  },
  confirm: async (id: number) => {
    const { data } = await api.post<Appointment>(`/appointments/${id}/confirm/`);
    return data;
  },
  checkIn: async (id: number) => {
    const { data } = await api.post<Appointment>(`/appointments/${id}/check-in/`);
    return data;
  },
  complete: async (id: number) => {
    const { data } = await api.post<Appointment>(`/appointments/${id}/complete/`);
    return data;
  },
  cancel: async (id: number) => {
    const { data } = await api.post<Appointment>(`/appointments/${id}/cancel/`);
    return data;
  },
};

export const consultationsApi = {
  list: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Consultation>>("/consultations/", { params });
    return data;
  },
  create: async (payload: Record<string, unknown>) => {
    const { data } = await api.post<Consultation>("/consultations/", payload);
    return data;
  },
  update: async (id: number, payload: Record<string, unknown>) => {
    const { data } = await api.patch<Consultation>(`/consultations/${id}/`, payload);
    return data;
  },
};

export const admissionsApi = {
  list: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Admission>>("/admissions/", { params });
    return data;
  },
  get: async (id: number) => {
    const { data } = await api.get<Admission>(`/admissions/${id}/`);
    return data;
  },
  create: async (payload: Partial<Admission>) => {
    const { data } = await api.post<Admission>("/admissions/", payload);
    return data;
  },
  updateNursingNotes: async (id: number, nursing_notes: string) => {
    const { data } = await api.patch<Admission>(`/admissions/${id}/nursing-notes/`, { nursing_notes });
    return data;
  },
};

export const bedsApi = {
  listWards: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Ward>>("/wards/", { params });
    return data;
  },
  createWard: async (payload: Partial<Ward>) => {
    const { data } = await api.post<Ward>("/wards/", payload);
    return data;
  },
  listBeds: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Bed>>("/beds/", { params });
    return data;
  },
  createBed: async (payload: Partial<Bed>) => {
    const { data } = await api.post<Bed>("/beds/", payload);
    return data;
  },
  updateBed: async (id: number, payload: Partial<Bed>) => {
    const { data } = await api.patch<Bed>(`/beds/${id}/`, payload);
    return data;
  },
  allocate: async (payload: { admission_id: number; bed_id: number; notes?: string }) => {
    const { data } = await api.post("/beds/allocate/", payload);
    return data;
  },
  release: async (bedId: number, payload?: { status?: string; notes?: string }) => {
    const { data } = await api.post<Bed>(`/beds/${bedId}/release/`, payload || {});
    return data;
  },
};

export const billingApi = {
  listBills: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Bill>>("/bills/", { params });
    return data;
  },
  getBill: async (id: number) => {
    const { data } = await api.get<Bill>(`/bills/${id}/`);
    return data;
  },
  createBill: async (payload: Record<string, unknown>) => {
    const { data } = await api.post<Bill>("/bills/", payload);
    return data;
  },
  updateBill: async (id: number, payload: Record<string, unknown>) => {
    const { data } = await api.patch<Bill>(`/bills/${id}/`, payload);
    return data;
  },
  addItem: async (billId: number, payload: Record<string, unknown>) => {
    const { data } = await api.post<Bill>(`/bills/${billId}/items/`, payload);
    return data;
  },
  deleteItem: async (billId: number, itemId: number) => {
    const { data } = await api.delete<Bill>(`/bills/${billId}/items/${itemId}/`);
    return data;
  },
  listPayments: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Payment>>("/payments/", { params });
    return data;
  },
  recordPayment: async (payload: {
    bill: number;
    amount: number | string;
    payment_mode: string;
    transaction_reference?: string;
    notes?: string;
  }) => {
    const { data } = await api.post<Payment>("/payments/", payload);
    return data;
  },
};

export const dischargesApi = {
  list: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<Discharge>>("/discharges/", { params });
    return data;
  },
  preview: async (admissionId: number) => {
    const { data } = await api.get<{
      patient: Patient;
      admission: Admission;
      bills: Bill[];
      total_amount: number;
      total_paid: number;
      outstanding_balance: number;
      can_discharge: boolean;
    }>("/discharges/preview/", { params: { admission_id: admissionId } });
    return data;
  },
  create: async (payload: Record<string, unknown>) => {
    const { data } = await api.post<Discharge>("/discharges/", payload);
    return data;
  },
};

export const labApi = {
  list: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<PaginatedResponse<LabTestOrder>>("/lab/", { params });
    return data;
  },
  create: async (payload: Partial<LabTestOrder>) => {
    const { data } = await api.post<LabTestOrder>("/lab/", payload);
    return data;
  },
  update: async (id: number, payload: Partial<LabTestOrder>) => {
    const { data } = await api.patch<LabTestOrder>(`/lab/${id}/`, payload);
    return data;
  },
};

export const dashboardApi = {
  stats: async (params?: Record<string, unknown>) => {
    const { data } = await api.get<DashboardStatsResponse>("/dashboard/stats/", { params });
    return data;
  },
  report: async (reportType: string, params?: Record<string, unknown>) => {
    const { data } = await api.get<{
      results: Record<string, unknown>[];
      count: number;
      total_revenue?: number;
      total_outstanding?: number;
    }>(`/reports/${reportType}/`, { params });
    return data;
  },
  exportReportCsv: async (reportType: string, params?: Record<string, unknown>) => {
    const response = await api.get(`/reports/${reportType}/`, {
      params: { ...params, export: "csv" },
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${reportType}_report.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

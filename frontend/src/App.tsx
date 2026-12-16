import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import { ProtectedRoute } from "@/routes/ProtectedRoute";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoginPage } from "@/pages/LoginPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { PatientsPage } from "@/pages/PatientsPage";
import { PatientProfilePage } from "@/pages/PatientProfilePage";
import { DoctorsPage } from "@/pages/DoctorsPage";
import { AppointmentsPage } from "@/pages/AppointmentsPage";
import { ConsultationsPage } from "@/pages/ConsultationsPage";
import { AdmissionsPage } from "@/pages/AdmissionsPage";
import { BedsPage } from "@/pages/BedsPage";
import { BillingPage } from "@/pages/BillingPage";
import { DischargePage } from "@/pages/DischargePage";
import { LabPage } from "@/pages/LabPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { AdminPage } from "@/pages/AdminPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="patients" element={<PatientsPage />} />
              <Route path="patients/:id" element={<PatientProfilePage />} />
              <Route
                path="doctors"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "RECEPTION", "DOCTOR", "NURSE"]}>
                    <DoctorsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="appointments"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "RECEPTION", "DOCTOR", "NURSE"]}>
                    <AppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="consultations"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "DOCTOR", "NURSE", "RECEPTION"]}>
                    <ConsultationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admissions"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING"]}>
                    <AdmissionsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="beds"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING"]}>
                    <BedsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="billing"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "BILLING", "RECEPTION", "DOCTOR"]}>
                    <BillingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="discharge"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "DOCTOR", "NURSE", "BILLING"]}>
                    <DischargePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="lab"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "LAB", "DOCTOR", "NURSE"]}>
                    <LabPage />
                  </ProtectedRoute>
                }
              />
              <Route path="reports" element={<ReportsPage />} />
              <Route
                path="admin"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminPage />
                  </ProtectedRoute>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;

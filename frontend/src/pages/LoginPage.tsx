import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Lock, ShieldCheck, Stethoscope, User } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { loginSchema } from "@/schemas";
import { extractErrorMessage } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleAuthButton } from "@/components/common/GoogleAuthButton";

type LoginForm = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  { role: "ADMIN", username: "admin", pass: "Admin@123", label: "Admin" },
  { role: "RECEPTION", username: "reception", pass: "Reception@123", label: "Reception" },
  { role: "DOCTOR", username: "dr_sharma", pass: "Doctor@123", label: "Doctor" },
  { role: "NURSE", username: "nurse", pass: "Nurse@123", label: "Nurse" },
  { role: "BILLING", username: "billing", pass: "Billing@123", label: "Billing" },
  { role: "LAB", username: "lab", pass: "Lab@123", label: "Lab Tech" },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const onSubmit = async (values: LoginForm) => {
    setSubmitting(true);
    try {
      const user = await login(values.username, values.password);
      toast.success(`Welcome back, ${user.full_name} (${user.role})`);
      navigate("/dashboard");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Invalid credentials"));
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (username: string, pass: string) => {
    setValue("username", username);
    setValue("password", pass);
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#0D9488] px-4 py-10">
      <div className="mx-auto grid w-full max-w-4xl items-center gap-8 lg:grid-cols-2">
        {/* Left Clinical Intro */}
        <div className="space-y-5 text-white">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-teal-200 backdrop-blur">
            <Stethoscope className="h-4 w-4" />
            MedCore Hospital Information Management System
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Unified Clinical, IPD &amp; Revenue Operations
          </h1>
          <p className="text-sm leading-relaxed text-blue-100">
            Manage the complete patient journey end-to-end: Registration &amp; UHID, OPD
            Appointments, Doctor Consultations, IPD Admissions, Atomic Bed Allocation,
            Itemized Billing, and Payment-Gated Discharge.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
            <div className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur">
              <div className="font-semibold text-white">Role-Based Access</div>
              <div className="mt-0.5 text-blue-100">6 enforced clinical &amp; billing roles</div>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur">
              <div className="font-semibold text-white">PostgreSQL + JWT</div>
              <div className="mt-0.5 text-blue-100">ACID transactions &amp; audit logging</div>
            </div>
          </div>
        </div>

        {/* Login Card */}
        <Card className="border-0 shadow-2xl">
          <CardHeader className="pb-2">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <CardTitle className="text-xl">Sign in to MedCore HIMS</CardTitle>
            <CardDescription>
              Enter your staff credentials or select a demo role below to evaluate.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="username">Username or Email</Label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="username"
                    placeholder="e.g. admin or reception"
                    className="pl-9"
                    {...register("username")}
                  />
                </div>
                {errors.username && (
                  <p className="text-xs text-red-600">{errors.username.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="Enter password"
                    className="pl-9"
                    {...register("password")}
                  />
                </div>
                {errors.password && (
                  <p className="text-xs text-red-600">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting ? "Signing in..." : "Sign In"}
              </Button>
            </form>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 shrink text-[11px] font-medium uppercase text-slate-400">or</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <GoogleAuthButton mode="login" />

            <div className="text-center text-xs text-slate-600">
              Don&apos;t have an account?{" "}
              <Link to="/register" className="font-semibold text-primary hover:underline">
                Register now
              </Link>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Quick-Fill Demo Accounts
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => quickFill(acc.username, acc.pass)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-left transition-colors hover:border-primary/40 hover:bg-blue-50"
                  >
                    <div className="text-xs font-semibold text-slate-800">{acc.label}</div>
                    <div className="truncate text-[10px] text-slate-500">@{acc.username}</div>
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-slate-400">
                Evaluation MVP with fictional patient data only.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

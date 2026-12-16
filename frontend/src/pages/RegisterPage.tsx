import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Lock, Mail, Phone, Stethoscope, User, UserPlus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { registerSchema } from "@/schemas";
import { extractErrorMessage } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleAuthButton } from "@/components/common/GoogleAuthButton";

type RegisterForm = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterForm) => {
    setSubmitting(true);
    try {
      const user = await registerUser({
        full_name: values.full_name,
        username: values.username,
        email: values.email,
        phone: values.phone || "",
        password: values.password,
      });
      toast.success(`Account created! Signed in as ${user.full_name} (${user.role})`);
      navigate("/dashboard");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Registration failed"));
    } finally {
      setSubmitting(false);
    }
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
            Create Your Staff Account
          </h1>
          <p className="text-sm leading-relaxed text-blue-100">
            Register with your email or continue instantly with Google OAuth. New self-registered
            accounts start with Reception access; Administrators can upgrade roles anytime.
          </p>
        </div>

        {/* Register Card */}
        <Card className="border-0 shadow-2xl">
          <CardHeader className="pb-2">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <UserPlus className="h-5 w-5" />
            </div>
            <CardTitle className="text-xl">Create MedCore Account</CardTitle>
            <CardDescription>
              Sign up with Google or fill in your staff account details below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <GoogleAuthButton mode="register" />

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 shrink text-[11px] font-medium uppercase text-slate-400">
                or register with email
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="full_name">Full Name *</Label>
                  <Input id="full_name" placeholder="e.g. Riya Sharma" {...register("full_name")} />
                  {errors.full_name && (
                    <p className="text-xs text-red-600">{errors.full_name.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="username">Username *</Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input id="username" placeholder="riya_sharma" className="pl-9" {...register("username")} />
                  </div>
                  {errors.username && (
                    <p className="text-xs text-red-600">{errors.username.message}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="email">Email *</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="riya@hospital.com"
                      className="pl-9"
                      {...register("email")}
                    />
                  </div>
                  {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="phone">Phone</Label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input id="phone" placeholder="+91-..." className="pl-9" {...register("phone")} />
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="password">Password *</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="password"
                      type="password"
                      placeholder="Min 8 chars"
                      className="pl-9"
                      {...register("password")}
                    />
                  </div>
                  {errors.password && (
                    <p className="text-xs text-red-600">{errors.password.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="confirm_password">Confirm Password *</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="confirm_password"
                      type="password"
                      placeholder="Repeat password"
                      className="pl-9"
                      {...register("confirm_password")}
                    />
                  </div>
                  {errors.confirm_password && (
                    <p className="text-xs text-red-600">{errors.confirm_password.message}</p>
                  )}
                </div>
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting ? "Creating account..." : "Create Account"}
              </Button>
            </form>

            <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-600">
              Already have an account?{" "}
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Sign In
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Building2, Calendar, Pencil, Plus, Power, Search, Stethoscope } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { doctorsApi } from "@/services/himsApi";
import { doctorSchema } from "@/schemas";
import { Doctor } from "@/types";
import { extractErrorMessage, formatCurrency } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type DoctorFormValues = z.infer<typeof doctorSchema>;

export function DoctorsPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMIN");
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [scheduleDoc, setScheduleDoc] = useState<Doctor | null>(null);
  const [editingDoc, setEditingDoc] = useState<Doctor | null>(null);

  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptDesc, setNewDeptDesc] = useState("");

  const { data: doctorsData, isLoading } = useQuery({
    queryKey: ["doctors", search, deptFilter],
    queryFn: () =>
      doctorsApi.list({
        page_size: 50,
        ...(search ? { search } : {}),
        ...(deptFilter ? { department: deptFilter } : {}),
      }),
  });

  const { data: deptsData } = useQuery({
    queryKey: ["departments"],
    queryFn: () => doctorsApi.listDepartments({ page_size: 50 }),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DoctorFormValues>({
    resolver: zodResolver(doctorSchema),
  });

  const openCreateDoctor = () => {
    setEditingDoc(null);
    reset({
      full_name: "",
      email: "",
      phone: "",
      department: deptsData?.results[0]?.id || 0,
      specialization: "",
      qualification: "",
      experience_years: 5,
      consultation_fee: 500,
    });
    setModalOpen(true);
  };

  const openEditDoctor = (doc: Doctor) => {
    setEditingDoc(doc);
    reset({
      full_name: doc.full_name,
      email: doc.email,
      phone: doc.phone,
      department: doc.department,
      specialization: doc.specialization,
      qualification: doc.qualification,
      experience_years: doc.experience_years,
      consultation_fee: Number(doc.consultation_fee),
    });
    setModalOpen(true);
  };

  const saveDoctorMutation = useMutation({
    mutationFn: (values: DoctorFormValues) =>
      editingDoc ? doctorsApi.update(editingDoc.id, values) : doctorsApi.create(values),
    onSuccess: (d) => {
      toast.success(editingDoc ? `Updated ${d.full_name}` : `Added ${d.full_name}`);
      queryClient.invalidateQueries({ queryKey: ["doctors"] });
      setModalOpen(false);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: number) => doctorsApi.toggleActive(id),
    onSuccess: (d) => {
      toast.success(`${d.full_name} is now ${d.is_active ? "Active" : "Inactive"}`);
      queryClient.invalidateQueries({ queryKey: ["doctors"] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const createDeptMutation = useMutation({
    mutationFn: () =>
      doctorsApi.createDepartment({
        name: newDeptName,
        code: newDeptCode.toUpperCase(),
        description: newDeptDesc,
      }),
    onSuccess: (dept) => {
      toast.success(`Department "${dept.name}" created`);
      queryClient.invalidateQueries({ queryKey: ["departments"] });
      setNewDeptName("");
      setNewDeptCode("");
      setNewDeptDesc("");
      setDeptModalOpen(false);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Doctors &amp; Departments</h1>
          <p className="text-xs text-slate-500">
            Clinical specialists, consultation fees, and weekly OPD schedules
          </p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setDeptModalOpen(true)}>
              <Building2 className="h-4 w-4" /> Add Department
            </Button>
            <Button onClick={openCreateDoctor}>
              <Plus className="h-4 w-4" /> Add Doctor
            </Button>
          </div>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctors by name, specialization, or ID..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="w-52"
          >
            <option value="">All Departments</option>
            {deptsData?.results.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </SelectField>
        </CardContent>
      </Card>

      {/* Doctors Grid */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {doctorsData?.results.map((doc) => (
            <Card key={doc.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Stethoscope className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-mono text-[11px] text-primary">{doc.doctor_id}</div>
                      <CardTitle>{doc.full_name}</CardTitle>
                    </div>
                  </div>
                  <Badge variant={doc.is_active ? "success" : "neutral"}>
                    {doc.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-slate-600">
                <div>
                  <span className="font-semibold text-slate-800">{doc.department_name}</span> •{" "}
                  {doc.specialization}
                </div>
                <div className="flex justify-between">
                  <span>{doc.qualification}</span>
                  <span className="font-medium">{doc.experience_years} yrs exp</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span>Consultation Fee</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(doc.consultation_fee)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Available:{" "}
                  {doc.available_days.length > 0 ? doc.available_days.join(", ") : "No slots configured"}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setScheduleDoc(doc)}
                    className="flex-1"
                  >
                    <Calendar className="h-3.5 w-3.5" /> Schedule
                  </Button>
                  {isAdmin && (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => openEditDoctor(doc)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleMutation.mutate(doc.id)}
                        title={doc.is_active ? "Deactivate" : "Activate"}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Doctor Schedule Modal */}
      <Dialog open={Boolean(scheduleDoc)} onOpenChange={(o) => !o && setScheduleDoc(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{scheduleDoc?.full_name} — Weekly Schedule</DialogTitle>
            <DialogDescription>
              {scheduleDoc?.department_name} ({scheduleDoc?.specialization})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {scheduleDoc?.availabilities.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No availability windows configured.
              </p>
            ) : (
              scheduleDoc?.availabilities.map((av) => (
                <div
                  key={av.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-slate-800">{av.day_name}</span>
                  <span className="font-mono text-slate-600">
                    {av.start_time.slice(0, 5)} – {av.end_time.slice(0, 5)} ({av.slot_duration_minutes} min)
                  </span>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Doctor Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingDoc ? "Edit Doctor" : "Add Doctor"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => saveDoctorMutation.mutate(v))} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Full Name *</Label>
                <Input {...register("full_name")} placeholder="Dr. Full Name" />
                {errors.full_name && <p className="text-xs text-red-600">{errors.full_name.message}</p>}
              </div>
              <div className="space-y-1">
                <Label>Department *</Label>
                <SelectField {...register("department")}>
                  {deptsData?.results.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>Email *</Label>
                <Input type="email" {...register("email")} />
                {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
              </div>
              <div className="space-y-1">
                <Label>Phone *</Label>
                <Input {...register("phone")} />
                {errors.phone && <p className="text-xs text-red-600">{errors.phone.message}</p>}
              </div>
              <div className="space-y-1">
                <Label>Specialization *</Label>
                <Input {...register("specialization")} placeholder="e.g. Cardiology" />
              </div>
              <div className="space-y-1">
                <Label>Qualification *</Label>
                <Input {...register("qualification")} placeholder="e.g. MBBS, MD" />
              </div>
              <div className="space-y-1">
                <Label>Experience (Years)</Label>
                <Input type="number" {...register("experience_years")} />
              </div>
              <div className="space-y-1">
                <Label>Consultation Fee (INR)</Label>
                <Input type="number" step="0.01" {...register("consultation_fee")} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveDoctorMutation.isPending}>
                {saveDoctorMutation.isPending ? "Saving..." : "Save Doctor"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Department Modal */}
      <Dialog open={deptModalOpen} onOpenChange={setDeptModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Department</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Department Name *</Label>
              <Input value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} placeholder="e.g. Dermatology" />
            </div>
            <div className="space-y-1">
              <Label>Code *</Label>
              <Input value={newDeptCode} onChange={(e) => setNewDeptCode(e.target.value)} placeholder="e.g. DERM" />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input value={newDeptDesc} onChange={(e) => setNewDeptDesc(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDeptModalOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!newDeptName || !newDeptCode || createDeptMutation.isPending}
                onClick={() => createDeptMutation.mutate()}
              >
                Create
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

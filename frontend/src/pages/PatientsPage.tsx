import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Eye, Pencil, Plus, Search, UserPlus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { patientsApi } from "@/services/himsApi";
import { patientSchema } from "@/schemas";
import { Patient } from "@/types";
import { extractErrorMessage, formatDate } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from "@/components/ui/table";
import { EmptyState } from "@/components/common/EmptyState";
import { PaginationControls } from "@/components/common/PaginationControls";

type PatientFormValues = z.infer<typeof patientSchema>;

export function PatientsPage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole("ADMIN", "RECEPTION");
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [genderFilter, setGenderFilter] = useState("");
  const [bloodGroupFilter, setBloodGroupFilter] = useState("");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const { data, isLoading } = useQuery({
    queryKey: ["patients", page, search, genderFilter, bloodGroupFilter],
    queryFn: () =>
      patientsApi.list({
        page,
        ...(search ? { search } : {}),
        ...(genderFilter ? { gender: genderFilter } : {}),
        ...(bloodGroupFilter ? { blood_group: bloodGroupFilter } : {}),
      }),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PatientFormValues>({
    resolver: zodResolver(patientSchema),
    defaultValues: {
      gender: "MALE",
    },
  });

  const openCreateModal = () => {
    setEditingPatient(null);
    reset({
      full_name: "",
      date_of_birth: "",
      age: undefined,
      gender: "MALE",
      phone: "",
      email: "",
      address: "",
      blood_group: "",
      emergency_contact_name: "",
      emergency_contact_phone: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (p: Patient) => {
    setEditingPatient(p);
    reset({
      full_name: p.full_name,
      date_of_birth: p.date_of_birth || "",
      age: p.computed_age ?? undefined,
      gender: p.gender,
      phone: p.phone,
      email: p.email || "",
      address: p.address || "",
      blood_group: p.blood_group || "",
      emergency_contact_name: p.emergency_contact_name || "",
      emergency_contact_phone: p.emergency_contact_phone || "",
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: PatientFormValues) => {
      const payload = {
        ...values,
        date_of_birth: values.date_of_birth || null,
        age: values.age ?? null,
        email: values.email || "",
        blood_group: values.blood_group || "",
      };
      if (editingPatient) {
        return patientsApi.update(editingPatient.id, payload);
      }
      return patientsApi.create(payload);
    },
    onSuccess: (saved) => {
      toast.success(
        editingPatient
          ? `Updated patient ${saved.uhid}`
          : `Registered patient ${saved.full_name} (${saved.uhid})`
      );
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setModalOpen(false);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Patient Registry</h1>
          <p className="text-xs text-slate-500">
            Manage patient demographics, auto-generated UHIDs, and clinical timelines
          </p>
        </div>
        {canEdit && (
          <Button onClick={openCreateModal}>
            <UserPlus className="h-4 w-4" /> Register Patient
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by UHID, full name, phone, or email..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={genderFilter}
            onChange={(e) => {
              setGenderFilter(e.target.value);
              setPage(1);
            }}
            className="w-40"
          >
            <option value="">All Genders</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </SelectField>
          <SelectField
            value={bloodGroupFilter}
            onChange={(e) => {
              setBloodGroupFilter(e.target.value);
              setPage(1);
            }}
            className="w-40"
          >
            <option value="">All Blood Groups</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </SelectField>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No patients match your search"
                description="Register a new patient or clear the active filters."
                action={
                  canEdit ? (
                    <Button size="sm" onClick={openCreateModal}>
                      <Plus className="h-4 w-4" /> Register Patient
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>UHID</TableHead>
                      <TableHead>Patient Name</TableHead>
                      <TableHead>Age / Gender</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Blood Group</TableHead>
                      <TableHead>Registered</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.results.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono text-xs font-semibold text-primary">
                          <Link to={`/patients/${p.id}`} className="hover:underline">
                            {p.uhid}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{p.full_name}</div>
                          {p.email && <div className="text-[11px] text-slate-400">{p.email}</div>}
                        </TableCell>
                        <TableCell className="text-xs">
                          {p.computed_age ?? "—"} yrs / {p.gender}
                        </TableCell>
                        <TableCell className="text-xs">{p.phone}</TableCell>
                        <TableCell className="text-xs font-medium">{p.blood_group || "—"}</TableCell>
                        <TableCell className="text-xs">{formatDate(p.registration_date)}</TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button variant="outline" size="sm" asChild>
                              <Link to={`/patients/${p.id}`}>
                                <Eye className="h-3.5 w-3.5" /> Profile
                              </Link>
                            </Button>
                            {canEdit && (
                              <Button variant="ghost" size="sm" onClick={() => openEditModal(p)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableWrapper>
              <PaginationControls page={page} totalCount={data.count} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      {/* Register / Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingPatient ? `Edit Patient (${editingPatient.uhid})` : "Register New Patient"}
            </DialogTitle>
            <DialogDescription>
              A unique UHID will be automatically assigned upon registration.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Full Name *</Label>
                <Input {...register("full_name")} placeholder="e.g. Aarav Mehta" />
                {errors.full_name && <p className="text-xs text-red-600">{errors.full_name.message}</p>}
              </div>
              <div className="space-y-1">
                <Label>Gender *</Label>
                <SelectField {...register("gender")}>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>Date of Birth</Label>
                <Input type="date" {...register("date_of_birth")} />
                {errors.date_of_birth && (
                  <p className="text-xs text-red-600">{errors.date_of_birth.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>Age (if DOB unknown)</Label>
                <Input type="number" min={0} max={130} {...register("age")} placeholder="Years" />
              </div>
              <div className="space-y-1">
                <Label>Phone Number *</Label>
                <Input {...register("phone")} placeholder="+91-9820100101" />
                {errors.phone && <p className="text-xs text-red-600">{errors.phone.message}</p>}
              </div>
              <div className="space-y-1">
                <Label>Email</Label>
                <Input type="email" {...register("email")} placeholder="patient@example.com" />
                {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
              </div>
              <div className="space-y-1">
                <Label>Blood Group</Label>
                <SelectField {...register("blood_group")}>
                  <option value="">Unknown / Optional</option>
                  {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>Emergency Contact Name</Label>
                <Input {...register("emergency_contact_name")} placeholder="Next of kin" />
              </div>
              <div className="space-y-1">
                <Label>Emergency Contact Phone</Label>
                <Input {...register("emergency_contact_phone")} placeholder="+91-..." />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Address</Label>
              <Textarea {...register("address")} placeholder="Street, City, Postal Code" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending
                  ? "Saving..."
                  : editingPatient
                  ? "Save Changes"
                  : "Register Patient"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

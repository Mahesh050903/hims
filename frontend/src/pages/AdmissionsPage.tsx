import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { BedDouble, ClipboardEdit, Plus, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { admissionsApi, doctorsApi, patientsApi } from "@/services/himsApi";
import { admissionSchema } from "@/schemas";
import { Admission } from "@/types";
import { extractErrorMessage, formatDateTime } from "@/utils/format";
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
import { StatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { PaginationControls } from "@/components/common/PaginationControls";

type AdmissionFormValues = z.infer<typeof admissionSchema>;

export function AdmissionsPage() {
  const { hasRole } = useAuth();
  const canAdmit = hasRole("ADMIN", "RECEPTION", "DOCTOR");
  const canUpdateNursing = hasRole("ADMIN", "NURSE", "DOCTOR");
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [admitModalOpen, setAdmitModalOpen] = useState(false);
  const [nursingAdm, setNursingAdm] = useState<Admission | null>(null);
  const [nursingText, setNursingText] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["admissions", page, search, statusFilter],
    queryFn: () =>
      admissionsApi.list({
        page,
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
  });

  const { data: patientsData } = useQuery({
    queryKey: ["patients-adm"],
    queryFn: () => patientsApi.list({ page_size: 100 }),
    enabled: admitModalOpen,
  });

  const { data: doctorsData } = useQuery({
    queryKey: ["doctors-adm"],
    queryFn: () => doctorsApi.list({ is_active: true, page_size: 100 }),
    enabled: admitModalOpen,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdmissionFormValues>({
    resolver: zodResolver(admissionSchema),
  });

  const admitMutation = useMutation({
    mutationFn: (values: AdmissionFormValues) => admissionsApi.create(values),
    onSuccess: (adm) => {
      toast.success(`Admitted ${adm.patient_name} (${adm.admission_number})`);
      queryClient.invalidateQueries({ queryKey: ["admissions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setAdmitModalOpen(false);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const nursingMutation = useMutation({
    mutationFn: () => admissionsApi.updateNursingNotes(nursingAdm!.id, nursingText),
    onSuccess: (adm) => {
      toast.success(`Updated nursing notes for ${adm.admission_number}`);
      queryClient.invalidateQueries({ queryKey: ["admissions"] });
      setNursingAdm(null);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">IPD Admissions</h1>
          <p className="text-xs text-slate-500">
            Manage inpatient admissions, nursing observations, and bed assignment links
          </p>
        </div>
        {canAdmit && (
          <Button
            onClick={() => {
              reset({ reason: "", notes: "" });
              setAdmitModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Admit Patient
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
              placeholder="Search admission #, patient, attending doctor..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-44"
          >
            <option value="">All Statuses</option>
            <option value="ADMITTED">Admitted (Active)</option>
            <option value="DISCHARGED">Discharged</option>
            <option value="CANCELLED">Cancelled</option>
          </SelectField>
        </CardContent>
      </Card>

      {/* Admissions Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No IPD admissions found" />
            </div>
          ) : (
            <>
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Admission #</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Attending Doctor</TableHead>
                      <TableHead>Admitted At</TableHead>
                      <TableHead>Allocated Bed</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.results.map((adm) => (
                      <TableRow key={adm.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {adm.admission_number}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{adm.patient_name}</div>
                          <div className="text-[11px] text-slate-400">{adm.patient_uhid}</div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-medium">{adm.doctor_name}</div>
                          <div className="text-[11px] text-slate-400">{adm.department_name}</div>
                        </TableCell>
                        <TableCell className="text-xs">{formatDateTime(adm.admission_date)}</TableCell>
                        <TableCell className="text-xs">
                          {adm.current_bed ? (
                            <span className="font-medium text-teal-700">
                              {adm.current_bed.bed_number} ({adm.current_bed.ward_name})
                            </span>
                          ) : adm.status === "ADMITTED" ? (
                            <Link to="/beds" className="text-primary hover:underline">
                              Assign Bed →
                            </Link>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={adm.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex gap-1.5">
                            {canUpdateNursing && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setNursingAdm(adm);
                                  setNursingText(adm.nursing_notes || "");
                                }}
                              >
                                <ClipboardEdit className="h-3.5 w-3.5" /> Nursing Notes
                              </Button>
                            )}
                            {adm.status === "ADMITTED" && !adm.current_bed && (
                              <Button variant="secondary" size="sm" asChild>
                                <Link to="/beds">
                                  <BedDouble className="h-3.5 w-3.5" /> Allocate Bed
                                </Link>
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

      {/* Admit Patient Modal */}
      <Dialog open={admitModalOpen} onOpenChange={setAdmitModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Admit Patient to IPD</DialogTitle>
            <DialogDescription>
              Duplicate active admissions for the same patient are automatically prevented.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => admitMutation.mutate(v))} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Patient *</Label>
                <SelectField {...register("patient")}>
                  <option value="">Select Patient</option>
                  {patientsData?.results.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.uhid} — {p.full_name}
                    </option>
                  ))}
                </SelectField>
                {errors.patient && <p className="text-xs text-red-600">{errors.patient.message}</p>}
              </div>

              <div className="space-y-1">
                <Label>Attending Doctor *</Label>
                <SelectField {...register("attending_doctor")}>
                  <option value="">Select Attending Doctor</option>
                  {doctorsData?.results.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.department_name})
                    </option>
                  ))}
                </SelectField>
                {errors.attending_doctor && (
                  <p className="text-xs text-red-600">{errors.attending_doctor.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <Label>Admission Reason *</Label>
              <Textarea {...register("reason")} placeholder="Clinical indication for inpatient care" />
              {errors.reason && <p className="text-xs text-red-600">{errors.reason.message}</p>}
            </div>

            <div className="space-y-1">
              <Label>Admission Notes</Label>
              <Textarea {...register("notes")} placeholder="Initial orders or ward preference" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAdmitModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={admitMutation.isPending}>
                {admitMutation.isPending ? "Admitting..." : "Confirm Admission"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Nursing Notes Modal */}
      <Dialog open={Boolean(nursingAdm)} onOpenChange={(o) => !o && setNursingAdm(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Nursing Notes — {nursingAdm?.admission_number}</DialogTitle>
            <DialogDescription>
              {nursingAdm?.patient_name} ({nursingAdm?.patient_uhid})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Textarea
              rows={5}
              value={nursingText}
              onChange={(e) => setNursingText(e.target.value)}
              placeholder="Record vitals, medication administration, fluid balance, and nursing observations..."
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setNursingAdm(null)}>
                Cancel
              </Button>
              <Button disabled={nursingMutation.isPending} onClick={() => nursingMutation.mutate()}>
                {nursingMutation.isPending ? "Saving..." : "Save Nursing Notes"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

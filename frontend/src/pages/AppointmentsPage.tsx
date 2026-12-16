import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { CalendarPlus, CheckCircle2, LogIn, Search, Stethoscope, XCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { appointmentsApi, doctorsApi, patientsApi } from "@/services/himsApi";
import { appointmentSchema } from "@/schemas";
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
import { StatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { PaginationControls } from "@/components/common/PaginationControls";

type AppointmentFormValues = z.infer<typeof appointmentSchema>;

export function AppointmentsPage() {
  const { hasRole } = useAuth();
  const canManage = hasRole("ADMIN", "RECEPTION");
  const isDoctorOrAdmin = hasRole("ADMIN", "DOCTOR");
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [bookModalOpen, setBookModalOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["appointments", page, search, statusFilter, dateFilter],
    queryFn: () =>
      appointmentsApi.list({
        page,
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(dateFilter ? { appointment_date: dateFilter } : {}),
      }),
  });

  const { data: patientsData } = useQuery({
    queryKey: ["patients-select"],
    queryFn: () => patientsApi.list({ page_size: 100 }),
    enabled: bookModalOpen,
  });

  const { data: doctorsData } = useQuery({
    queryKey: ["doctors-select"],
    queryFn: () => doctorsApi.list({ is_active: true, page_size: 100 }),
    enabled: bookModalOpen,
  });

  const todayIso = new Date().toISOString().slice(0, 10);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<AppointmentFormValues>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      appointment_date: todayIso,
      time_slot: "",
      reason: "",
    },
  });

  const selectedDoctorId = watch("doctor");
  const selectedDate = watch("appointment_date");

  useEffect(() => {
    if (selectedDoctorId && doctorsData?.results) {
      const doc = doctorsData.results.find((d) => d.id === Number(selectedDoctorId));
      if (doc) setValue("department", doc.department);
    }
  }, [selectedDoctorId, doctorsData, setValue]);

  const { data: availabilityData, isFetching: loadingSlots } = useQuery({
    queryKey: ["doctor-slots", selectedDoctorId, selectedDate],
    queryFn: () => doctorsApi.availability(Number(selectedDoctorId), selectedDate),
    enabled: Boolean(bookModalOpen && selectedDoctorId && selectedDate),
  });

  const bookMutation = useMutation({
    mutationFn: (values: AppointmentFormValues) =>
      appointmentsApi.create({
        ...values,
        time_slot: values.time_slot.length === 5 ? `${values.time_slot}:00` : values.time_slot,
      }),
    onSuccess: (appt) => {
      toast.success(`Booked ${appt.appointment_number} for ${appt.patient_name}`);
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setBookModalOpen(false);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, type }: { id: number; type: "confirm" | "checkIn" | "complete" | "cancel" }) =>
      appointmentsApi[type](id),
    onSuccess: (appt) => {
      toast.success(`Appointment ${appt.appointment_number} updated to ${appt.status}`);
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">OPD Appointments</h1>
          <p className="text-xs text-slate-500">
            Book time slots with real-time doctor availability &amp; manage OPD check-ins
          </p>
        </div>
        {canManage && (
          <Button
            onClick={() => {
              reset({ appointment_date: todayIso, time_slot: "", reason: "", notes: "" });
              setBookModalOpen(true);
            }}
          >
            <CalendarPlus className="h-4 w-4" /> Book Appointment
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search appointment #, patient, doctor..."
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
            <option value="BOOKED">Booked</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CHECKED_IN">Checked In</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </SelectField>
          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            className="w-40"
          />
          {dateFilter && (
            <Button variant="ghost" size="sm" onClick={() => setDateFilter("")}>
              Clear Date
            </Button>
          )}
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
              <EmptyState title="No appointments found" />
            </div>
          ) : (
            <>
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Appt #</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Doctor &amp; Dept</TableHead>
                      <TableHead>Date &amp; Time</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.results.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-mono text-xs font-semibold">{a.appointment_number}</TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{a.patient_name}</div>
                          <div className="text-[11px] text-slate-400">{a.patient_uhid}</div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-medium text-slate-800">{a.doctor_name}</div>
                          <div className="text-[11px] text-slate-400">{a.department_name}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{formatDate(a.appointment_date)}</div>
                          <div className="font-mono text-slate-500">{a.time_slot.slice(0, 5)}</div>
                        </TableCell>
                        <TableCell className="max-w-[180px] truncate text-xs" title={a.reason}>
                          {a.reason}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={a.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {canManage && a.status === "BOOKED" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => actionMutation.mutate({ id: a.id, type: "confirm" })}
                              >
                                Confirm
                              </Button>
                            )}
                            {canManage && (a.status === "BOOKED" || a.status === "CONFIRMED") && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => actionMutation.mutate({ id: a.id, type: "checkIn" })}
                              >
                                <LogIn className="h-3.5 w-3.5" /> Check-In
                              </Button>
                            )}
                            {isDoctorOrAdmin &&
                              !a.has_consultation &&
                              a.status !== "CANCELLED" && (
                                <Button
                                  variant="default"
                                  size="sm"
                                  onClick={() => navigate(`/consultations?appointment=${a.id}`)}
                                >
                                  <Stethoscope className="h-3.5 w-3.5" /> Consult
                                </Button>
                              )}
                            {isDoctorOrAdmin && a.status === "CHECKED_IN" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => actionMutation.mutate({ id: a.id, type: "complete" })}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                              </Button>
                            )}
                            {canManage && a.status !== "COMPLETED" && a.status !== "CANCELLED" && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-red-600 hover:text-red-700"
                                onClick={() => actionMutation.mutate({ id: a.id, type: "cancel" })}
                              >
                                <XCircle className="h-3.5 w-3.5" />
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

      {/* Book Appointment Modal */}
      <Dialog open={bookModalOpen} onOpenChange={setBookModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Book OPD Appointment</DialogTitle>
            <DialogDescription>
              Select patient, doctor, and date to view real-time available slots.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => bookMutation.mutate(v))} className="space-y-4">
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
                <Label>Doctor *</Label>
                <SelectField {...register("doctor")}>
                  <option value="">Select Doctor</option>
                  {doctorsData?.results.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.department_name})
                    </option>
                  ))}
                </SelectField>
                {errors.doctor && <p className="text-xs text-red-600">{errors.doctor.message}</p>}
              </div>

              <div className="space-y-1">
                <Label>Appointment Date *</Label>
                <Input type="date" min={todayIso} {...register("appointment_date")} />
                {errors.appointment_date && (
                  <p className="text-xs text-red-600">{errors.appointment_date.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <Label>Selected Time Slot *</Label>
                <Input readOnly placeholder="Pick a slot below" {...register("time_slot")} />
                {errors.time_slot && <p className="text-xs text-red-600">{errors.time_slot.message}</p>}
              </div>
            </div>

            {/* Real-time slot picker */}
            {selectedDoctorId && selectedDate && (
              <div className="space-y-2">
                <Label>Available Slots for {selectedDate}</Label>
                {loadingSlots ? (
                  <Skeleton className="h-16 w-full" />
                ) : !availabilityData?.slots || availabilityData.slots.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                    No schedule slots available for this doctor on the selected date.
                  </p>
                ) : (
                  <div className="grid max-h-40 grid-cols-4 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-6">
                    {availabilityData.slots.map((slot) => {
                      const chosen = watch("time_slot") === slot.time;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={!slot.is_available}
                          onClick={() => setValue("time_slot", slot.time, { shouldValidate: true })}
                          className={`rounded-md px-2 py-1.5 font-mono text-xs font-medium transition-colors ${
                            !slot.is_available
                              ? "cursor-not-allowed bg-slate-100 text-slate-400 line-through"
                              : chosen
                              ? "bg-primary text-white shadow-sm"
                              : "border border-slate-200 bg-white text-slate-700 hover:border-primary hover:bg-blue-50"
                          }`}
                        >
                          {slot.time}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              <Label>Reason for Visit *</Label>
              <Textarea {...register("reason")} placeholder="Chief complaint or reason for visit" />
              {errors.reason && <p className="text-xs text-red-600">{errors.reason.message}</p>}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setBookModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={bookMutation.isPending}>
                {bookMutation.isPending ? "Booking..." : "Book Appointment"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { FilePlus2, Pill, Plus, Printer, Search, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { appointmentsApi, consultationsApi } from "@/services/himsApi";
import { Consultation, PrescriptionItem } from "@/types";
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
import { EmptyState } from "@/components/common/EmptyState";

const EMPTY_MED: PrescriptionItem = {
  medicine_name: "",
  dosage: "",
  frequency: "",
  duration: "",
  instructions: "",
};

export function ConsultationsPage() {
  const { hasRole } = useAuth();
  const canCreate = hasRole("ADMIN", "DOCTOR");
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [viewing, setViewing] = useState<Consultation | null>(null);

  const [appointmentId, setAppointmentId] = useState<string>("");
  const [symptoms, setSymptoms] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [treatmentAdvice, setTreatmentAdvice] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [prescriptionNotes, setPrescriptionNotes] = useState("");
  const [items, setItems] = useState<PrescriptionItem[]>([{ ...EMPTY_MED }]);
  const [markCompleted, setMarkCompleted] = useState(true);

  useEffect(() => {
    const apptParam = searchParams.get("appointment");
    if (apptParam && canCreate) {
      setAppointmentId(apptParam);
      setModalOpen(true);
    }
  }, [searchParams, canCreate]);

  const { data, isLoading } = useQuery({
    queryKey: ["consultations", search],
    queryFn: () => consultationsApi.list({ ...(search ? { search } : {}) }),
  });

  const { data: apptsData } = useQuery({
    queryKey: ["appointments-for-consult"],
    queryFn: () => appointmentsApi.list({ page_size: 100 }),
    enabled: modalOpen,
  });

  const eligibleAppointments =
    apptsData?.results.filter(
      (a) => !a.has_consultation && a.status !== "CANCELLED"
    ) || [];

  const createMutation = useMutation({
    mutationFn: () => {
      const validItems = items.filter((i) => i.medicine_name.trim() && i.dosage.trim());
      return consultationsApi.create({
        appointment: Number(appointmentId),
        symptoms,
        diagnosis,
        clinical_notes: clinicalNotes,
        treatment_advice: treatmentAdvice,
        follow_up_date: followUpDate || null,
        prescription_notes: prescriptionNotes,
        prescription_items: validItems,
        mark_completed: markCompleted,
      });
    },
    onSuccess: (c) => {
      toast.success(`Consultation recorded for ${c.patient_name}`);
      queryClient.invalidateQueries({ queryKey: ["consultations"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setModalOpen(false);
      setSearchParams({});
      setAppointmentId("");
      setSymptoms("");
      setDiagnosis("");
      setClinicalNotes("");
      setTreatmentAdvice("");
      setFollowUpDate("");
      setPrescriptionNotes("");
      setItems([{ ...EMPTY_MED }]);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const updateItem = (idx: number, field: keyof PrescriptionItem, value: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Clinical Consultations</h1>
          <p className="text-xs text-slate-500">
            Record diagnoses, clinical notes, and structured digital prescriptions
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setModalOpen(true)}>
            <FilePlus2 className="h-4 w-4" /> New Consultation
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search diagnosis, symptoms, patient, or doctor..."
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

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
              <EmptyState title="No consultations recorded yet" />
            </div>
          ) : (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Appt #</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Diagnosis</TableHead>
                    <TableHead>Visit Date</TableHead>
                    <TableHead>Medicines</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.results.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-xs">{c.appointment_number}</TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900">{c.patient_name}</div>
                        <div className="text-[11px] text-slate-400">{c.patient_uhid}</div>
                      </TableCell>
                      <TableCell className="text-xs">{c.doctor_name}</TableCell>
                      <TableCell className="max-w-[200px] truncate text-xs font-medium">
                        {c.diagnosis}
                      </TableCell>
                      <TableCell className="text-xs">{formatDateTime(c.visit_date)}</TableCell>
                      <TableCell className="text-xs">
                        {c.prescription?.items?.length || 0} item(s)
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => setViewing(c)}>
                          <Pill className="h-3.5 w-3.5" /> View Rx
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          )}
        </CardContent>
      </Card>

      {/* Create Consultation Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Record Doctor Consultation &amp; Prescription</DialogTitle>
            <DialogDescription>
              Link to an active appointment, enter clinical findings, and prescribe medications.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Appointment *</Label>
              <SelectField
                value={appointmentId}
                onChange={(e) => setAppointmentId(e.target.value)}
              >
                <option value="">Select Appointment</option>
                {eligibleAppointments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.appointment_number} — {a.patient_name} ({a.doctor_name}, {a.appointment_date})
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Symptoms *</Label>
                <Textarea value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder="Presenting symptoms & vitals" />
              </div>
              <div className="space-y-1">
                <Label>Diagnosis *</Label>
                <Textarea value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Primary & differential diagnosis" />
              </div>
              <div className="space-y-1">
                <Label>Clinical Notes</Label>
                <Textarea value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Treatment Advice</Label>
                <Textarea value={treatmentAdvice} onChange={(e) => setTreatmentAdvice(e.target.value)} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Follow-up Date</Label>
                <Input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Prescription Notes</Label>
                <Input value={prescriptionNotes} onChange={(e) => setPrescriptionNotes(e.target.value)} placeholder="General medication instructions" />
              </div>
            </div>

            {/* Prescription Items Builder */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-slate-800">Prescription Items</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setItems((prev) => [...prev, { ...EMPTY_MED }])}
                >
                  <Plus className="h-3.5 w-3.5" /> Add Medicine
                </Button>
              </div>
              {items.map((item, idx) => (
                <div key={idx} className="grid gap-2 rounded-lg bg-white p-2.5 border border-slate-100 sm:grid-cols-5">
                  <Input
                    placeholder="Medicine name"
                    value={item.medicine_name}
                    onChange={(e) => updateItem(idx, "medicine_name", e.target.value)}
                  />
                  <Input
                    placeholder="Dosage (500mg)"
                    value={item.dosage}
                    onChange={(e) => updateItem(idx, "dosage", e.target.value)}
                  />
                  <Input
                    placeholder="Freq (1-0-1)"
                    value={item.frequency}
                    onChange={(e) => updateItem(idx, "frequency", e.target.value)}
                  />
                  <Input
                    placeholder="Duration (5 days)"
                    value={item.duration}
                    onChange={(e) => updateItem(idx, "duration", e.target.value)}
                  />
                  <div className="flex gap-1">
                    <Input
                      placeholder="Instructions"
                      value={item.instructions}
                      onChange={(e) => updateItem(idx, "instructions", e.target.value)}
                    />
                    {items.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
              />
              Automatically mark linked appointment as <strong>COMPLETED</strong>
            </label>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!appointmentId || !symptoms || !diagnosis || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? "Saving..." : "Save Consultation"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* View Prescription Modal */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Consultation &amp; Prescription</DialogTitle>
            <DialogDescription>
              {viewing?.patient_name} ({viewing?.patient_uhid}) • {viewing?.doctor_name}
            </DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4 text-xs">
              <div className="rounded-lg bg-slate-50 p-3 space-y-1.5">
                <div><strong>Symptoms:</strong> {viewing.symptoms}</div>
                <div><strong>Diagnosis:</strong> {viewing.diagnosis}</div>
                {viewing.clinical_notes && <div><strong>Clinical Notes:</strong> {viewing.clinical_notes}</div>}
                {viewing.treatment_advice && <div><strong>Advice:</strong> {viewing.treatment_advice}</div>}
              </div>

              <div>
                <h4 className="mb-2 font-semibold text-slate-800">Prescribed Medications</h4>
                {!viewing.prescription || viewing.prescription.items.length === 0 ? (
                  <p className="text-slate-400">No medicines prescribed.</p>
                ) : (
                  <TableWrapper>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Medicine</TableHead>
                          <TableHead>Dosage</TableHead>
                          <TableHead>Frequency</TableHead>
                          <TableHead>Duration</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {viewing.prescription.items.map((it, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-medium">{it.medicine_name}</TableCell>
                            <TableCell>{it.dosage}</TableCell>
                            <TableCell>{it.frequency}</TableCell>
                            <TableCell>{it.duration}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableWrapper>
                )}
              </div>

              <div className="no-print flex justify-end gap-2">
                <Button variant="outline" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print Rx
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

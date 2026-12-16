import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldAlert } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { admissionsApi, dischargesApi } from "@/services/himsApi";
import { extractErrorMessage, formatCurrency, formatDateTime } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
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

export function DischargePage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMIN");
  const canProcessDischarge = hasRole("ADMIN", "DOCTOR", "BILLING");
  const queryClient = useQueryClient();

  const [selectedAdmissionId, setSelectedAdmissionId] = useState("");
  const [finalDiagnosis, setFinalDiagnosis] = useState("");
  const [dischargeSummary, setDischargeSummary] = useState("");
  const [medicationAdvice, setMedicationAdvice] = useState("");
  const [followUpInstructions, setFollowUpInstructions] = useState("");
  const [adminOverride, setAdminOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  const { data: activeAdmissions } = useQuery({
    queryKey: ["admissions-active-discharge"],
    queryFn: () => admissionsApi.list({ status: "ADMITTED", page_size: 100 }),
  });

  const { data: preview, isFetching: loadingPreview } = useQuery({
    queryKey: ["discharge-preview", selectedAdmissionId],
    queryFn: () => dischargesApi.preview(Number(selectedAdmissionId)),
    enabled: Boolean(selectedAdmissionId),
  });

  const { data: historyData, isLoading: loadingHistory } = useQuery({
    queryKey: ["discharges"],
    queryFn: () => dischargesApi.list({ page_size: 50 }),
  });

  const dischargeMutation = useMutation({
    mutationFn: () =>
      dischargesApi.create({
        admission: Number(selectedAdmissionId),
        final_diagnosis: finalDiagnosis,
        discharge_summary: dischargeSummary,
        medication_advice: medicationAdvice,
        follow_up_instructions: followUpInstructions,
        admin_override: adminOverride,
        override_reason: overrideReason,
      }),
    onSuccess: (d) => {
      toast.success(
        `Patient ${d.patient_name} discharged (${d.discharge_number}). Allocated bed released to AVAILABLE.`
      );
      queryClient.invalidateQueries({ queryKey: ["discharges"] });
      queryClient.invalidateQueries({ queryKey: ["admissions-active-discharge"] });
      queryClient.invalidateQueries({ queryKey: ["admissions"] });
      queryClient.invalidateQueries({ queryKey: ["beds"] });
      queryClient.invalidateQueries({ queryKey: ["wards"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setSelectedAdmissionId("");
      setFinalDiagnosis("");
      setDischargeSummary("");
      setMedicationAdvice("");
      setFollowUpInstructions("");
      setAdminOverride(false);
      setOverrideReason("");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const hasOutstanding = (preview?.outstanding_balance ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Patient Discharge Workflow</h1>
        <p className="text-xs text-slate-500">
          Verify zero outstanding balance, finalize clinical summary, and atomically release bed
        </p>
      </div>

      {/* Discharge Wizard Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Process Inpatient Discharge
          </CardTitle>
          <CardDescription>
            Select an active admission to inspect billing clearance and allocated bed details.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="max-w-lg space-y-1">
            <Label>Select Active IPD Admission *</Label>
            <SelectField
              value={selectedAdmissionId}
              onChange={(e) => {
                setSelectedAdmissionId(e.target.value);
                setAdminOverride(false);
                setOverrideReason("");
              }}
            >
              <option value="">-- Choose an active admission --</option>
              {activeAdmissions?.results.map((adm) => (
                <option key={adm.id} value={adm.id}>
                  {adm.admission_number} — {adm.patient_name} ({adm.patient_uhid})
                </option>
              ))}
            </SelectField>
          </div>

          {loadingPreview && <Skeleton className="h-40 w-full rounded-xl" />}

          {preview && (
            <div className="space-y-5">
              {/* Patient + Admission + Financial Clearance Cards */}
              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1">
                  <div className="font-semibold text-slate-900">Patient &amp; Admission</div>
                  <div className="text-sm font-bold text-primary">{preview.patient.full_name}</div>
                  <div>UHID: {preview.patient.uhid}</div>
                  <div>Admission: {preview.admission.admission_number}</div>
                  <div>Doctor: {preview.admission.doctor_name}</div>
                  <div>
                    Bed:{" "}
                    {preview.admission.current_bed
                      ? `${preview.admission.current_bed.bed_number} (${preview.admission.current_bed.ward_name})`
                      : "No bed assigned"}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
                  <div className="font-semibold text-slate-900">Financial Summary</div>
                  <div className="flex justify-between">
                    <span>Total Billed:</span>
                    <span className="font-semibold">{formatCurrency(preview.total_amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Paid:</span>
                    <span className="font-semibold text-emerald-700">
                      {formatCurrency(preview.total_paid)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold">
                    <span>Outstanding:</span>
                    <span className={hasOutstanding ? "text-red-600" : "text-emerald-700"}>
                      {formatCurrency(preview.outstanding_balance)}
                    </span>
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-4 text-xs flex flex-col justify-between ${
                    hasOutstanding
                      ? "border-red-200 bg-red-50 text-red-900"
                      : "border-emerald-200 bg-emerald-50 text-emerald-900"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {hasOutstanding ? (
                      <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    )}
                    <div>
                      <div className="font-bold">
                        {hasOutstanding ? "Discharge Blocked" : "Clearance Approved"}
                      </div>
                      <p className="mt-1 leading-relaxed">
                        {hasOutstanding
                          ? `Outstanding balance of ${formatCurrency(
                              preview.outstanding_balance
                            )} must be cleared before discharge.`
                          : "All admission bills are settled. Ready for final discharge and bed release."}
                      </p>
                    </div>
                  </div>
                  {hasOutstanding && (
                    <Button variant="outline" size="sm" className="mt-3 bg-white" asChild>
                      <Link to="/billing">Go to Billing &amp; Collect Payment →</Link>
                    </Button>
                  )}
                </div>
              </div>

              {/* Admin Override Option */}
              {hasOutstanding && isAdmin && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                    <input
                      type="checkbox"
                      checked={adminOverride}
                      onChange={(e) => setAdminOverride(e.target.checked)}
                    />
                    <ShieldAlert className="h-4 w-4 text-amber-700" />
                    Admin Override: Allow discharge with outstanding dues (Creates Audit Log)
                  </label>
                  {adminOverride && (
                    <div className="space-y-1">
                      <Label>Mandatory Override Reason *</Label>
                      <Textarea
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="e.g. Corporate credit approval reference or management waiver..."
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Discharge Clinical Form */}
              {canProcessDischarge && (
                <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Final Diagnosis *</Label>
                      <Textarea
                        value={finalDiagnosis}
                        onChange={(e) => setFinalDiagnosis(e.target.value)}
                        placeholder="Confirmed diagnosis at discharge"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Discharge Summary *</Label>
                      <Textarea
                        value={dischargeSummary}
                        onChange={(e) => setDischargeSummary(e.target.value)}
                        placeholder="Hospital course, procedures performed, condition at discharge"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Medication Advice</Label>
                      <Textarea
                        value={medicationAdvice}
                        onChange={(e) => setMedicationAdvice(e.target.value)}
                        placeholder="Discharge prescription summary"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Follow-up Instructions</Label>
                      <Textarea
                        value={followUpInstructions}
                        onChange={(e) => setFollowUpInstructions(e.target.value)}
                        placeholder="Next OPD visit date and warning signs"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end pt-2">
                    <Button
                      disabled={
                        !finalDiagnosis ||
                        !dischargeSummary ||
                        (hasOutstanding && (!isAdmin || !adminOverride || !overrideReason.trim())) ||
                        dischargeMutation.isPending
                      }
                      onClick={() => dischargeMutation.mutate()}
                    >
                      {dischargeMutation.isPending
                        ? "Processing Discharge..."
                        : "Confirm Final Discharge & Release Bed"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Discharge History */}
      <Card>
        <CardHeader>
          <CardTitle>Completed Discharges</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loadingHistory ? (
            <div className="p-5">
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Discharge #</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Admission #</TableHead>
                    <TableHead>Final Diagnosis</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyData?.results.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-mono text-xs font-semibold">{d.discharge_number}</TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900">{d.patient_name}</div>
                        <div className="text-[11px] text-slate-400">{d.patient_uhid}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{d.admission_number}</TableCell>
                      <TableCell className="max-w-[220px] truncate text-xs">{d.final_diagnosis}</TableCell>
                      <TableCell className="text-xs">{formatDateTime(d.discharge_date)}</TableCell>
                      <TableCell>
                        <StatusBadge status={d.discharge_status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

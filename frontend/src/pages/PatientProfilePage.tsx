import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, CreditCard, FileText, FlaskConical, Phone, User } from "lucide-react";
import { patientsApi } from "@/services/himsApi";
import { formatCurrency, formatDate, formatDateTime } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from "@/components/ui/table";

type HistoryTab = "appointments" | "consultations" | "admissions" | "billing" | "discharges" | "lab";

export function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<HistoryTab>("appointments");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["patient-history", id],
    queryFn: () => patientsApi.history(Number(id)),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-red-600">
          Failed to load patient profile.
        </CardContent>
      </Card>
    );
  }

  const p = data.patient;
  const tabs: { key: HistoryTab; label: string; count: number }[] = [
    { key: "appointments", label: "Appointments", count: data.appointments.length },
    { key: "consultations", label: "Consultations", count: data.consultations.length },
    { key: "admissions", label: "Admissions", count: data.admissions.length },
    { key: "billing", label: "Bills & Payments", count: data.bills.length },
    { key: "discharges", label: "Discharges", count: data.discharges.length },
    { key: "lab", label: "Lab Orders", count: data.lab_orders.length },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" asChild>
          <Link to="/patients">
            <ArrowLeft className="h-4 w-4" /> Back to Patients
          </Link>
        </Button>
      </div>

      {/* Patient Demographic Header */}
      <Card>
        <CardContent className="grid gap-6 p-6 md:grid-cols-3">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <User className="h-7 w-7" />
            </div>
            <div>
              <div className="font-mono text-xs font-semibold text-primary">{p.uhid}</div>
              <h1 className="text-xl font-bold text-slate-900">{p.full_name}</h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {p.computed_age ?? "—"} yrs • {p.gender} • Blood Group:{" "}
                <span className="font-semibold text-slate-800">{p.blood_group || "N/A"}</span>
              </p>
            </div>
          </div>

          <div className="space-y-1.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Phone className="h-3.5 w-3.5 text-slate-400" /> {p.phone}
            </div>
            <div>Email: {p.email || "—"}</div>
            <div>Address: {p.address || "—"}</div>
          </div>

          <div className="space-y-1.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-slate-400" /> Registered:{" "}
              {formatDate(p.registration_date)}
            </div>
            <div>Emergency Contact: {p.emergency_contact_name || "—"}</div>
            <div>Emergency Phone: {p.emergency_contact_phone || "—"}</div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
              tab === t.key
                ? "bg-primary text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            {tab === "billing" ? (
              <CreditCard className="h-4 w-4 text-primary" />
            ) : tab === "lab" ? (
              <FlaskConical className="h-4 w-4 text-primary" />
            ) : (
              <FileText className="h-4 w-4 text-primary" />
            )}
            {tabs.find((t) => t.key === tab)?.label} History
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {tab === "appointments" && (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Appt #</TableHead>
                    <TableHead>Date &amp; Slot</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.appointments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-xs text-slate-400">
                        No appointment history
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.appointments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-mono text-xs">{a.appointment_number}</TableCell>
                        <TableCell className="text-xs">
                          {formatDate(a.appointment_date)} at {a.time_slot.slice(0, 5)}
                        </TableCell>
                        <TableCell className="text-xs">{a.doctor_name}</TableCell>
                        <TableCell className="text-xs">{a.reason}</TableCell>
                        <TableCell>
                          <StatusBadge status={a.status} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrapper>
          )}

          {tab === "consultations" && (
            <div className="divide-y divide-slate-100 p-4 space-y-4">
              {data.consultations.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">No consultations recorded</p>
              ) : (
                data.consultations.map((c) => (
                  <div key={c.id} className="pt-3 first:pt-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-900">
                        {c.diagnosis} — <span className="text-slate-500 font-normal">{c.doctor_name}</span>
                      </div>
                      <div className="text-xs text-slate-400">{formatDateTime(c.visit_date)}</div>
                    </div>
                    <p className="text-xs text-slate-600">
                      <span className="font-medium">Symptoms:</span> {c.symptoms}
                    </p>
                    {c.prescription && c.prescription.items.length > 0 && (
                      <div className="rounded-lg bg-slate-50 p-3 text-xs">
                        <div className="font-semibold text-slate-700 mb-1">Prescription:</div>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                          {c.prescription.items.map((item, idx) => (
                            <li key={idx}>
                              {item.medicine_name} ({item.dosage}) — {item.frequency} for {item.duration}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "admissions" && (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Admission #</TableHead>
                    <TableHead>Doctor / Dept</TableHead>
                    <TableHead>Admitted At</TableHead>
                    <TableHead>Bed</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.admissions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-xs text-slate-400">
                        No IPD admissions
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.admissions.map((adm) => (
                      <TableRow key={adm.id}>
                        <TableCell className="font-mono text-xs">{adm.admission_number}</TableCell>
                        <TableCell className="text-xs">
                          {adm.doctor_name} ({adm.department_name})
                        </TableCell>
                        <TableCell className="text-xs">{formatDateTime(adm.admission_date)}</TableCell>
                        <TableCell className="text-xs">
                          {adm.current_bed ? `${adm.current_bed.bed_number} (${adm.current_bed.ward_name})` : "—"}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={adm.status} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrapper>
          )}

          {tab === "billing" && (
            <div className="space-y-4 p-4">
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bill #</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Grand Total</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Outstanding</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.bills.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-6 text-center text-xs text-slate-400">
                          No bills recorded
                        </TableCell>
                      </TableRow>
                    ) : (
                      data.bills.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell className="font-mono text-xs">{b.bill_number}</TableCell>
                          <TableCell className="text-xs">{formatDate(b.bill_date)}</TableCell>
                          <TableCell className="text-xs font-medium">{formatCurrency(b.grand_total)}</TableCell>
                          <TableCell className="text-xs text-emerald-700">{formatCurrency(b.total_paid)}</TableCell>
                          <TableCell className="text-xs font-semibold text-red-600">
                            {formatCurrency(b.outstanding_balance)}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={b.payment_status} />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableWrapper>

              {data.payments.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Payment History
                  </h4>
                  <TableWrapper>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Payment #</TableHead>
                          <TableHead>Bill #</TableHead>
                          <TableHead>Mode</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Date</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.payments.map((pay) => (
                          <TableRow key={pay.id}>
                            <TableCell className="font-mono text-xs">{pay.payment_number}</TableCell>
                            <TableCell className="font-mono text-xs">{pay.bill_number}</TableCell>
                            <TableCell className="text-xs">{pay.payment_mode}</TableCell>
                            <TableCell className="text-xs font-semibold text-emerald-700">
                              {formatCurrency(pay.amount)}
                            </TableCell>
                            <TableCell className="text-xs">{formatDateTime(pay.payment_date)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableWrapper>
                </div>
              )}
            </div>
          )}

          {tab === "discharges" && (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Discharge #</TableHead>
                    <TableHead>Admission #</TableHead>
                    <TableHead>Final Diagnosis</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.discharges.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-xs text-slate-400">
                        No discharge records
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.discharges.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-mono text-xs">{d.discharge_number}</TableCell>
                        <TableCell className="font-mono text-xs">{d.admission_number}</TableCell>
                        <TableCell className="text-xs">{d.final_diagnosis}</TableCell>
                        <TableCell className="text-xs">{formatDateTime(d.discharge_date)}</TableCell>
                        <TableCell>
                          <StatusBadge status={d.discharge_status} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrapper>
          )}

          {tab === "lab" && (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Test Name</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Result Summary</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.lab_orders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-xs text-slate-400">
                        No laboratory orders
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.lab_orders.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="font-mono text-xs">{l.order_number}</TableCell>
                        <TableCell className="text-xs font-medium">{l.test_name}</TableCell>
                        <TableCell>
                          <StatusBadge status={l.priority} />
                        </TableCell>
                        <TableCell className="text-xs">{l.result_summary || "Pending"}</TableCell>
                        <TableCell>
                          <StatusBadge status={l.status} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrapper>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

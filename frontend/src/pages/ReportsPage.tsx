import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Search } from "lucide-react";
import { dashboardApi } from "@/services/himsApi";
import { extractErrorMessage, formatCurrency, formatDate } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

const REPORT_TYPES = [
  { key: "patients", label: "Patient Registrations" },
  { key: "appointments", label: "Appointments" },
  { key: "doctor-appointments", label: "Doctor Appointments" },
  { key: "admissions", label: "Admissions" },
  { key: "bed-occupancy", label: "Bed Occupancy" },
  { key: "revenue", label: "Revenue" },
  { key: "outstanding-dues", label: "Outstanding Dues" },
  { key: "discharges", label: "Discharges" },
];

export function ReportsPage() {
  const [reportType, setReportType] = useState("patients");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const params = {
    ...(search ? { search } : {}),
    ...(startDate ? { start_date: startDate } : {}),
    ...(endDate ? { end_date: endDate } : {}),
  };

  const { data, isLoading } = useQuery({
    queryKey: ["report", reportType, search, startDate, endDate],
    queryFn: () => dashboardApi.report(reportType, params),
  });

  const handleExport = async () => {
    try {
      await dashboardApi.exportReportCsv(reportType, params);
      toast.success("CSV report exported");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Export failed"));
    }
  };

  const rows = (data?.results || []) as Record<string, unknown>[];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Clinical &amp; Financial Reports</h1>
          <p className="text-xs text-slate-500">
            Filter live hospital datasets and export CSV reports
          </p>
        </div>
        <Button variant="outline" onClick={handleExport}>
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2">
        {REPORT_TYPES.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setReportType(r.key)}
            className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              reportType === r.key
                ? "bg-primary text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter results..."
              className="pl-9"
            />
          </div>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-40"
          />
          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-40"
          />
          {(search || startDate || endDate) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("");
                setStartDate("");
                setEndDate("");
              }}
            >
              Reset
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Report Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>
            {REPORT_TYPES.find((r) => r.key === reportType)?.label} ({data?.count ?? 0})
          </CardTitle>
          {data?.total_revenue !== undefined && (
            <span className="text-sm font-bold text-emerald-700">
              Total Collected: {formatCurrency(data.total_revenue)}
            </span>
          )}
          {data?.total_outstanding !== undefined && (
            <span className="text-sm font-bold text-red-600">
              Total Outstanding: {formatCurrency(data.total_outstanding)}
            </span>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-5">
              <Skeleton className="h-32 w-full" />
            </div>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              No records match the selected filters.
            </p>
          ) : (
            <TableWrapper>
              {reportType === "patients" && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>UHID</TableHead>
                      <TableHead>Patient Name</TableHead>
                      <TableHead>Gender</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Blood Group</TableHead>
                      <TableHead>Registered</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{String(r.uhid)}</TableCell>
                        <TableCell className="font-medium">{String(r.full_name)}</TableCell>
                        <TableCell className="text-xs">{String(r.gender)}</TableCell>
                        <TableCell className="text-xs">{String(r.phone)}</TableCell>
                        <TableCell className="text-xs">{String(r.blood_group || "—")}</TableCell>
                        <TableCell className="text-xs">{formatDate(String(r.registration_date))}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {reportType === "appointments" && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Appt #</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Doctor</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{String(r.appointment_number)}</TableCell>
                        <TableCell>{String(r.patient_name)}</TableCell>
                        <TableCell className="text-xs">{String(r.doctor_name)}</TableCell>
                        <TableCell className="text-xs">{formatDate(String(r.appointment_date))}</TableCell>
                        <TableCell>
                          <StatusBadge status={String(r.status)} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {reportType === "doctor-appointments" && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Doctor ID</TableHead>
                      <TableHead>Doctor</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Completed</TableHead>
                      <TableHead>Cancelled</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{String(r.doctor_id)}</TableCell>
                        <TableCell className="font-medium">{String(r.doctor_name)}</TableCell>
                        <TableCell className="text-xs">{String(r.department)}</TableCell>
                        <TableCell className="font-semibold">{String(r.total_appointments)}</TableCell>
                        <TableCell className="text-emerald-700">{String(r.completed_appointments)}</TableCell>
                        <TableCell className="text-red-600">{String(r.cancelled_appointments)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {reportType === "admissions" && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Admission #</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Doctor</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{String(r.admission_number)}</TableCell>
                        <TableCell>{String(r.patient_name)}</TableCell>
                        <TableCell className="text-xs">{String(r.doctor_name)}</TableCell>
                        <TableCell className="text-xs">{String(r.department_name)}</TableCell>
                        <TableCell>
                          <StatusBadge status={String(r.status)} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {reportType === "bed-occupancy" && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ward</TableHead>
                      <TableHead>Floor</TableHead>
                      <TableHead>Total Beds</TableHead>
                      <TableHead>Available</TableHead>
                      <TableHead>Occupied</TableHead>
                      <TableHead>Occupancy %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{String(r.ward_name)}</TableCell>
                        <TableCell className="text-xs">{String(r.floor)}</TableCell>
                        <TableCell>{String(r.total_beds)}</TableCell>
                        <TableCell className="text-emerald-700">{String(r.available_beds)}</TableCell>
                        <TableCell className="text-red-600">{String(r.occupied_beds)}</TableCell>
                        <TableCell className="font-semibold">{String(r.occupancy_rate)}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {reportType === "revenue" && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Payment #</TableHead>
                      <TableHead>Bill #</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{String(r.payment_number)}</TableCell>
                        <TableCell className="font-mono text-xs">{String(r.bill_number)}</TableCell>
                        <TableCell>{String(r.patient_name)}</TableCell>
                        <TableCell className="text-xs">{String(r.payment_mode)}</TableCell>
                        <TableCell className="font-semibold text-emerald-700">
                          {formatCurrency(Number(r.amount))}
                        </TableCell>
                        <TableCell className="text-xs">{formatDate(String(r.payment_date))}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {reportType === "outstanding-dues" && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bill #</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Grand Total</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Outstanding</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{String(r.bill_number)}</TableCell>
                        <TableCell>{String(r.patient_name)}</TableCell>
                        <TableCell>{formatCurrency(Number(r.grand_total))}</TableCell>
                        <TableCell className="text-emerald-700">{formatCurrency(Number(r.total_paid))}</TableCell>
                        <TableCell className="font-bold text-red-600">
                          {formatCurrency(Number(r.outstanding_balance))}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={String(r.payment_status)} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {reportType === "discharges" && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Discharge #</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Admission #</TableHead>
                      <TableHead>Final Diagnosis</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{String(r.discharge_number)}</TableCell>
                        <TableCell>{String(r.patient_name)}</TableCell>
                        <TableCell className="font-mono text-xs">{String(r.admission_number)}</TableCell>
                        <TableCell className="text-xs">{String(r.final_diagnosis)}</TableCell>
                        <TableCell>
                          <StatusBadge status={String(r.discharge_status)} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TableWrapper>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

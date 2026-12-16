import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Activity,
  BedDouble,
  CalendarClock,
  CreditCard,
  DollarSign,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { dashboardApi } from "@/services/himsApi";
import { formatCurrency, formatDate } from "@/utils/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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

const BED_COLORS = ["#16A34A", "#DC2626", "#F59E0B", "#64748B"];

export function DashboardPage() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard-stats", startDate, endDate],
    queryFn: () =>
      dashboardApi.stats({
        ...(startDate ? { start_date: startDate } : {}),
        ...(endDate ? { end_date: endDate } : {}),
      }),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <p className="text-sm font-medium text-red-600">Unable to load dashboard metrics.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const s = data.summary;
  const kpis = [
    {
      label: "Total Patients",
      value: s.total_patients,
      icon: Users,
      accent: "bg-blue-50 text-blue-600",
      to: "/patients",
    },
    {
      label: "Today's Appointments",
      value: s.todays_appointments,
      icon: CalendarClock,
      accent: "bg-teal-50 text-teal-600",
      to: "/appointments",
    },
    {
      label: "Active Admissions",
      value: s.active_admissions,
      icon: Activity,
      accent: "bg-amber-50 text-amber-600",
      to: "/admissions",
    },
    {
      label: "Occupied Beds",
      value: `${s.occupied_beds} / ${s.total_beds}`,
      icon: BedDouble,
      accent: "bg-red-50 text-red-600",
      to: "/beds",
    },
    {
      label: "Available Beds",
      value: s.available_beds,
      icon: BedDouble,
      accent: "bg-emerald-50 text-emerald-600",
      to: "/beds",
    },
    {
      label: "Pending Payments",
      value: formatCurrency(s.pending_payments),
      sub: `${s.pending_bills_count} open bills`,
      icon: CreditCard,
      accent: "bg-orange-50 text-orange-600",
      to: "/billing",
    },
    {
      label: "Total Revenue",
      value: formatCurrency(s.total_revenue),
      icon: DollarSign,
      accent: "bg-indigo-50 text-indigo-600",
      to: "/reports",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Date Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hospital Operations Dashboard</h1>
          <p className="text-xs text-slate-500">
            Real-time metrics across OPD, IPD, Wards, Billing, and Lab backed by PostgreSQL
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-8 w-36 text-xs"
            aria-label="Start date"
          />
          <span className="text-xs text-slate-400">to</span>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-8 w-36 text-xs"
            aria-label="End date"
          />
          {(startDate || endDate) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} to={kpi.to} className="block">
              <Card className="transition-all hover:border-primary/40 hover:shadow-md">
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                    <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                      {kpi.value}
                    </p>
                    {kpi.sub && <p className="mt-0.5 text-[11px] text-slate-400">{kpi.sub}</p>}
                  </div>
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${kpi.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Weekly Appointments</CardTitle>
            <CardDescription>7-day OPD appointment volume &amp; completions</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.weekly_appointments}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="total" name="Total" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Patient Registrations</CardTitle>
            <CardDescription>New UHID registrations trend</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.charts.monthly_registrations}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Patients"
                  stroke="#0D9488"
                  fill="#0D9488"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Revenue Overview</CardTitle>
            <CardDescription>Collected payments over recent months</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.charts.revenue_overview}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bed Occupancy Statistics</CardTitle>
            <CardDescription>Real-time bed distribution across statuses</CardDescription>
          </CardHeader>
          <CardContent className="grid h-64 grid-cols-1 items-center gap-2 sm:grid-cols-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.bed_status_breakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={3}
                >
                  {data.charts.bed_status_breakdown.map((entry, idx) => (
                    <Cell key={entry.name} fill={BED_COLORS[idx % BED_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2 text-xs">
              {data.charts.bed_occupancy_by_ward.map((w) => (
                <div key={w.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="font-semibold text-slate-800">{w.name}</div>
                  <div className="mt-0.5 flex gap-3 text-[11px] text-slate-500">
                    <span className="text-emerald-700">{w.available} Avail</span>
                    <span className="text-red-600">{w.occupied} Occ</span>
                    <span className="text-amber-600">{w.cleaning} Clean</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tables Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Today&apos;s Appointments</CardTitle>
              <CardDescription>Scheduled OPD visits for today</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/appointments">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.tables.todays_appointments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-6 text-center text-xs text-slate-400">
                        No appointments scheduled for today
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.tables.todays_appointments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-mono text-xs">{a.time_slot.slice(0, 5)}</TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{a.patient_name}</div>
                          <div className="text-[11px] text-slate-400">{a.patient_uhid}</div>
                        </TableCell>
                        <TableCell className="text-xs">{a.doctor_name}</TableCell>
                        <TableCell>
                          <StatusBadge status={a.status} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrapper>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Patient Registrations</CardTitle>
              <CardDescription>Latest UHID profiles created</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/patients">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>UHID</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Registered</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.tables.recent_patients.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs text-primary">
                        <Link to={`/patients/${p.id}`} className="hover:underline">
                          {p.uhid}
                        </Link>
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">{p.full_name}</TableCell>
                      <TableCell className="text-xs">{p.phone}</TableCell>
                      <TableCell className="text-xs">{formatDate(p.registration_date)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent IPD Admissions</CardTitle>
              <CardDescription>Inpatient admissions &amp; assigned beds</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admissions">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Admission #</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Bed</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.tables.recent_admissions.map((adm) => (
                    <TableRow key={adm.id}>
                      <TableCell className="font-mono text-xs">{adm.admission_number}</TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900">{adm.patient_name}</div>
                        <div className="text-[11px] text-slate-400">{adm.doctor_name}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {adm.current_bed ? `${adm.current_bed.bed_number} (${adm.current_bed.ward_name})` : "Unassigned"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={adm.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Pending Payments</CardTitle>
              <CardDescription>Invoices with outstanding balances</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/billing">Manage Billing</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bill #</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Balance</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.tables.pending_payments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-6 text-center text-xs text-slate-400">
                        All bills are settled
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.tables.pending_payments.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell className="font-mono text-xs">{b.bill_number}</TableCell>
                        <TableCell className="font-medium text-slate-900">{b.patient_name}</TableCell>
                        <TableCell className="font-semibold text-red-600">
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

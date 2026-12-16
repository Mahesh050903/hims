import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FlaskConical, Plus, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { doctorsApi, labApi, patientsApi } from "@/services/himsApi";
import { LabTestOrder } from "@/types";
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

export function LabPage() {
  const { hasRole } = useAuth();
  const canOrder = hasRole("ADMIN", "DOCTOR", "LAB");
  const canUpdateResult = hasRole("ADMIN", "LAB");
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [orderOpen, setOrderOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<LabTestOrder | null>(null);

  // Order form
  const [patientId, setPatientId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [testName, setTestName] = useState("");
  const [testCategory, setTestCategory] = useState("Pathology");
  const [priority, setPriority] = useState<LabTestOrder["priority"]>("ROUTINE");

  // Update Result form
  const [resStatus, setResStatus] = useState<LabTestOrder["status"]>("COMPLETED");
  const [resSummary, setResSummary] = useState("");
  const [resNotes, setResNotes] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["lab-orders", search, statusFilter],
    queryFn: () =>
      labApi.list({
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
  });

  const { data: patientsData } = useQuery({
    queryKey: ["patients-lab"],
    queryFn: () => patientsApi.list({ page_size: 100 }),
    enabled: orderOpen,
  });

  const { data: doctorsData } = useQuery({
    queryKey: ["doctors-lab"],
    queryFn: () => doctorsApi.list({ is_active: true, page_size: 100 }),
    enabled: orderOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      labApi.create({
        patient: Number(patientId),
        doctor: Number(doctorId),
        test_name: testName,
        test_category: testCategory,
        priority,
      }),
    onSuccess: (o) => {
      toast.success(`Lab order ${o.order_number} created`);
      queryClient.invalidateQueries({ queryKey: ["lab-orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setOrderOpen(false);
      setTestName("");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      labApi.update(editingOrder!.id, {
        status: resStatus,
        result_summary: resSummary,
        result_notes: resNotes,
      }),
    onSuccess: (o) => {
      toast.success(`Updated lab order ${o.order_number} (${o.status})`);
      queryClient.invalidateQueries({ queryKey: ["lab-orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setEditingOrder(null);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const openResultModal = (o: LabTestOrder) => {
    setEditingOrder(o);
    setResStatus(o.status === "ORDERED" ? "IN_PROGRESS" : o.status);
    setResSummary(o.result_summary || "");
    setResNotes(o.result_notes || "");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Laboratory Worklist</h1>
          <p className="text-xs text-slate-500">
            Track diagnostic test orders, sample collection, and clinical results
          </p>
        </div>
        {canOrder && (
          <Button onClick={() => setOrderOpen(true)}>
            <Plus className="h-4 w-4" /> Order Lab Test
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order #, test name, patient..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
          >
            <option value="">All Statuses</option>
            <option value="ORDERED">Ordered</option>
            <option value="SAMPLE_COLLECTED">Sample Collected</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </SelectField>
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
              <EmptyState title="No lab test orders found" />
            </div>
          ) : (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Test &amp; Category</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Result Summary</TableHead>
                    <TableHead>Ordered At</TableHead>
                    {canUpdateResult && <TableHead className="text-right">Action</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.results.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono text-xs font-semibold">{o.order_number}</TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900">{o.patient_name}</div>
                        <div className="text-[11px] text-slate-400">{o.patient_uhid}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-medium">{o.test_name}</div>
                        <div className="text-[11px] text-slate-400">{o.test_category}</div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={o.priority} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={o.status} />
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate text-xs">
                        {o.result_summary || "—"}
                      </TableCell>
                      <TableCell className="text-xs">{formatDateTime(o.ordered_at)}</TableCell>
                      {canUpdateResult && (
                        <TableCell className="text-right">
                          <Button variant="outline" size="sm" onClick={() => openResultModal(o)}>
                            <FlaskConical className="h-3.5 w-3.5" /> Update
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          )}
        </CardContent>
      </Card>

      {/* Order Lab Test Modal */}
      <Dialog open={orderOpen} onOpenChange={setOrderOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Order Laboratory Test</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Patient *</Label>
              <SelectField value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                <option value="">Select Patient</option>
                {patientsData?.results.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.uhid} — {p.full_name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="space-y-1">
              <Label>Ordering Doctor *</Label>
              <SelectField value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                <option value="">Select Doctor</option>
                {doctorsData?.results.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="space-y-1">
              <Label>Test Name *</Label>
              <Input
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                placeholder="e.g. Complete Blood Count (CBC)"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Category</Label>
                <Input value={testCategory} onChange={(e) => setTestCategory(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Priority</Label>
                <SelectField
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as LabTestOrder["priority"])}
                >
                  <option value="ROUTINE">Routine</option>
                  <option value="URGENT">Urgent</option>
                  <option value="STAT">STAT</option>
                </SelectField>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOrderOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!patientId || !doctorId || !testName || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                Create Order
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Update Result Modal */}
      <Dialog open={Boolean(editingOrder)} onOpenChange={(o) => !o && setEditingOrder(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Update Lab Order {editingOrder?.order_number}</DialogTitle>
            <DialogDescription>
              {editingOrder?.test_name} • {editingOrder?.patient_name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Status</Label>
              <SelectField
                value={resStatus}
                onChange={(e) => setResStatus(e.target.value as LabTestOrder["status"])}
              >
                <option value="ORDERED">Ordered</option>
                <option value="SAMPLE_COLLECTED">Sample Collected</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </SelectField>
            </div>
            <div className="space-y-1">
              <Label>Result Summary</Label>
              <Textarea
                value={resSummary}
                onChange={(e) => setResSummary(e.target.value)}
                placeholder="Key lab values & findings"
              />
            </div>
            <div className="space-y-1">
              <Label>Result Notes</Label>
              <Textarea
                value={resNotes}
                onChange={(e) => setResNotes(e.target.value)}
                placeholder="Reference ranges or pathologist comments"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditingOrder(null)}>
                Cancel
              </Button>
              <Button disabled={updateMutation.isPending} onClick={() => updateMutation.mutate()}>
                Save Result
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

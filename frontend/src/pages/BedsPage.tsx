import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BedDouble, Building2, Plus, Search, Unlock, UserCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { admissionsApi, bedsApi } from "@/services/himsApi";
import { Bed } from "@/types";
import { extractErrorMessage, formatCurrency } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/common/StatusBadge";

const BED_CARD_STYLE: Record<string, string> = {
  AVAILABLE: "border-emerald-200 bg-emerald-50/50 hover:border-emerald-400",
  OCCUPIED: "border-red-200 bg-red-50/50 hover:border-red-300",
  CLEANING: "border-amber-200 bg-amber-50/50 hover:border-amber-300",
  MAINTENANCE: "border-slate-200 bg-slate-100/70",
};

export function BedsPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMIN");
  const canAllocate = hasRole("ADMIN", "NURSE", "RECEPTION", "DOCTOR");
  const canRelease = hasRole("ADMIN", "NURSE", "DOCTOR");
  const queryClient = useQueryClient();

  const [wardFilter, setWardFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  const [wardModalOpen, setWardModalOpen] = useState(false);
  const [bedModalOpen, setBedModalOpen] = useState(false);
  const [allocateBed, setAllocateBed] = useState<Bed | null>(null);
  const [editBed, setEditBed] = useState<Bed | null>(null);
  const [selectedAdmissionId, setSelectedAdmissionId] = useState("");
  const [allocNotes, setAllocNotes] = useState("");

  // Ward form
  const [wardName, setWardName] = useState("");
  const [wardType, setWardType] = useState("GENERAL");
  const [wardFloor, setWardFloor] = useState("1st Floor");

  // Bed form
  const [bedWardId, setBedWardId] = useState("");
  const [bedNumber, setBedNumber] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [bedType, setBedType] = useState("STANDARD");
  const [dailyCharge, setDailyCharge] = useState("1500");
  const [bedStatus, setBedStatus] = useState("AVAILABLE");

  const { data: wardsData } = useQuery({
    queryKey: ["wards"],
    queryFn: () => bedsApi.listWards({ page_size: 50 }),
  });

  const { data: bedsData, isLoading } = useQuery({
    queryKey: ["beds", wardFilter, statusFilter, search],
    queryFn: () =>
      bedsApi.listBeds({
        page_size: 100,
        ...(wardFilter ? { ward: wardFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search ? { search } : {}),
      }),
  });

  const { data: admissionsData } = useQuery({
    queryKey: ["active-admissions-for-bed"],
    queryFn: () => admissionsApi.list({ status: "ADMITTED", page_size: 100 }),
    enabled: Boolean(allocateBed),
  });

  const unallocatedAdmissions =
    admissionsData?.results.filter((adm) => !adm.current_bed) || [];

  const createWardMutation = useMutation({
    mutationFn: () =>
      bedsApi.createWard({
        name: wardName,
        ward_type: wardType,
        floor: wardFloor,
      }),
    onSuccess: (w) => {
      toast.success(`Ward "${w.name}" created`);
      queryClient.invalidateQueries({ queryKey: ["wards"] });
      setWardName("");
      setWardModalOpen(false);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const saveBedMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ward: Number(bedWardId),
        bed_number: bedNumber,
        room_number: roomNumber,
        bed_type: bedType,
        daily_charge: Number(dailyCharge),
        status: bedStatus as Bed["status"],
      };
      return editBed ? bedsApi.updateBed(editBed.id, payload) : bedsApi.createBed(payload);
    },
    onSuccess: (b) => {
      toast.success(editBed ? `Updated bed ${b.bed_number}` : `Added bed ${b.bed_number}`);
      queryClient.invalidateQueries({ queryKey: ["beds"] });
      queryClient.invalidateQueries({ queryKey: ["wards"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setBedModalOpen(false);
      setEditBed(null);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const allocateMutation = useMutation({
    mutationFn: () =>
      bedsApi.allocate({
        admission_id: Number(selectedAdmissionId),
        bed_id: allocateBed!.id,
        notes: allocNotes,
      }),
    onSuccess: () => {
      toast.success(`Bed ${allocateBed?.bed_number} allocated successfully`);
      queryClient.invalidateQueries({ queryKey: ["beds"] });
      queryClient.invalidateQueries({ queryKey: ["wards"] });
      queryClient.invalidateQueries({ queryKey: ["admissions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setAllocateBed(null);
      setSelectedAdmissionId("");
      setAllocNotes("");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const releaseMutation = useMutation({
    mutationFn: ({ bedId, targetStatus }: { bedId: number; targetStatus: string }) =>
      bedsApi.release(bedId, { status: targetStatus }),
    onSuccess: (b) => {
      toast.success(`Bed ${b.bed_number} updated to ${b.status}`);
      queryClient.invalidateQueries({ queryKey: ["beds"] });
      queryClient.invalidateQueries({ queryKey: ["wards"] });
      queryClient.invalidateQueries({ queryKey: ["admissions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const openAddBed = () => {
    setEditBed(null);
    setBedWardId(String(wardsData?.results[0]?.id || ""));
    setBedNumber("");
    setRoomNumber("");
    setBedType("STANDARD");
    setDailyCharge("1500");
    setBedStatus("AVAILABLE");
    setBedModalOpen(true);
  };

  const openEditBed = (b: Bed) => {
    setEditBed(b);
    setBedWardId(String(b.ward));
    setBedNumber(b.bed_number);
    setRoomNumber(b.room_number);
    setBedType(b.bed_type);
    setDailyCharge(String(b.daily_charge));
    setBedStatus(b.status);
    setBedModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Ward &amp; Bed Management</h1>
          <p className="text-xs text-slate-500">
            Visual real-time bed occupancy grid with atomic allocation and release
          </p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setWardModalOpen(true)}>
              <Building2 className="h-4 w-4" /> Create Ward
            </Button>
            <Button onClick={openAddBed}>
              <Plus className="h-4 w-4" /> Add Bed
            </Button>
          </div>
        )}
      </div>

      {/* Ward Summary Pills */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {wardsData?.results.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => setWardFilter(wardFilter === String(w.id) ? "" : String(w.id))}
            className={`rounded-xl border p-3.5 text-left transition-all ${
              wardFilter === String(w.id)
                ? "border-primary bg-blue-50/70 shadow-sm"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">{w.name}</span>
              <span className="text-[11px] text-slate-400">{w.floor}</span>
            </div>
            <div className="mt-2 flex items-center gap-3 text-xs">
              <span className="font-semibold text-emerald-700">{w.available_beds} Avail</span>
              <span className="font-semibold text-red-600">{w.occupied_beds} Occ</span>
              <span className="text-slate-400">/ {w.total_beds} total</span>
            </div>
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
              placeholder="Search bed number, room, or ward..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="w-48"
          >
            <option value="">All Wards</option>
            {wardsData?.results.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-44"
          >
            <option value="">All Statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="OCCUPIED">Occupied</option>
            <option value="CLEANING">Cleaning</option>
            <option value="MAINTENANCE">Maintenance</option>
          </SelectField>
        </CardContent>
      </Card>

      {/* Visual Bed Grid */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {bedsData?.results.map((bed) => (
            <Card
              key={bed.id}
              className={`border-2 transition-all ${BED_CARD_STYLE[bed.status] || ""}`}
            >
              <CardContent className="flex h-full flex-col justify-between p-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BedDouble className="h-4 w-4 text-slate-700" />
                      <span className="font-bold text-slate-900">{bed.bed_number}</span>
                    </div>
                    <StatusBadge status={bed.status} />
                  </div>
                  <div className="text-xs text-slate-600">
                    <div>{bed.ward_name}</div>
                    <div className="text-[11px] text-slate-400">
                      Room {bed.room_number} • {bed.bed_type} • {formatCurrency(bed.daily_charge)}/day
                    </div>
                  </div>

                  {bed.current_occupant && (
                    <div className="rounded-lg border border-red-200/70 bg-white/80 p-2 text-xs">
                      <div className="font-semibold text-slate-900">
                        {bed.current_occupant.patient_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {bed.current_occupant.admission_number} ({bed.current_occupant.patient_uhid})
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/60">
                  {bed.status === "AVAILABLE" && canAllocate && (
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => setAllocateBed(bed)}
                    >
                      <UserCheck className="h-3.5 w-3.5" /> Allocate
                    </Button>
                  )}
                  {bed.status === "OCCUPIED" && canRelease && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => releaseMutation.mutate({ bedId: bed.id, targetStatus: "AVAILABLE" })}
                    >
                      <Unlock className="h-3.5 w-3.5" /> Release
                    </Button>
                  )}
                  {(bed.status === "CLEANING" || bed.status === "MAINTENANCE") && canRelease && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => releaseMutation.mutate({ bedId: bed.id, targetStatus: "AVAILABLE" })}
                    >
                      Mark Available
                    </Button>
                  )}
                  {isAdmin && (
                    <Button variant="ghost" size="sm" onClick={() => openEditBed(bed)}>
                      Edit
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Allocate Bed Modal */}
      <Dialog open={Boolean(allocateBed)} onOpenChange={(o) => !o && setAllocateBed(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Allocate Bed {allocateBed?.bed_number}</DialogTitle>
            <DialogDescription>
              {allocateBed?.ward_name} • Room {allocateBed?.room_number} (
              {formatCurrency(allocateBed?.daily_charge)}/day)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Active Admission (Unassigned) *</Label>
              <SelectField
                value={selectedAdmissionId}
                onChange={(e) => setSelectedAdmissionId(e.target.value)}
              >
                <option value="">Select Admitted Patient</option>
                {unallocatedAdmissions.map((adm) => (
                  <option key={adm.id} value={adm.id}>
                    {adm.admission_number} — {adm.patient_name} ({adm.patient_uhid})
                  </option>
                ))}
              </SelectField>
              {unallocatedAdmissions.length === 0 && (
                <p className="text-[11px] text-amber-700">
                  All active admissions currently have beds assigned. Admit a patient first.
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label>Allocation Notes</Label>
              <Input
                value={allocNotes}
                onChange={(e) => setAllocNotes(e.target.value)}
                placeholder="Optional telemetry or isolation note"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAllocateBed(null)}>
                Cancel
              </Button>
              <Button
                disabled={!selectedAdmissionId || allocateMutation.isPending}
                onClick={() => allocateMutation.mutate()}
              >
                {allocateMutation.isPending ? "Allocating..." : "Confirm Allocation"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Ward Modal */}
      <Dialog open={wardModalOpen} onOpenChange={setWardModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Hospital Ward</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Ward Name *</Label>
              <Input value={wardName} onChange={(e) => setWardName(e.target.value)} placeholder="e.g. Surgical Ward B" />
            </div>
            <div className="space-y-1">
              <Label>Ward Type</Label>
              <SelectField value={wardType} onChange={(e) => setWardType(e.target.value)}>
                <option value="GENERAL">General Ward</option>
                <option value="SEMI_PRIVATE">Semi-Private</option>
                <option value="PRIVATE">Private</option>
                <option value="ICU">ICU</option>
                <option value="NICU">NICU</option>
                <option value="MATERNITY">Maternity</option>
                <option value="EMERGENCY">Emergency</option>
              </SelectField>
            </div>
            <div className="space-y-1">
              <Label>Floor *</Label>
              <Input value={wardFloor} onChange={(e) => setWardFloor(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setWardModalOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!wardName || !wardFloor || createWardMutation.isPending}
                onClick={() => createWardMutation.mutate()}
              >
                Create Ward
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Bed Modal */}
      <Dialog open={bedModalOpen} onOpenChange={setBedModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editBed ? `Edit Bed ${editBed.bed_number}` : "Add New Bed"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Ward *</Label>
              <SelectField value={bedWardId} onChange={(e) => setBedWardId(e.target.value)}>
                {wardsData?.results.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Bed Number *</Label>
                <Input value={bedNumber} onChange={(e) => setBedNumber(e.target.value)} placeholder="e.g. G-109" />
              </div>
              <div className="space-y-1">
                <Label>Room Number *</Label>
                <Input value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} placeholder="e.g. R-105" />
              </div>
              <div className="space-y-1">
                <Label>Bed Type</Label>
                <SelectField value={bedType} onChange={(e) => setBedType(e.target.value)}>
                  <option value="STANDARD">Standard</option>
                  <option value="ICU">ICU</option>
                  <option value="VENTILATOR">Ventilator</option>
                  <option value="PEDIATRIC">Pediatric</option>
                  <option value="MATERNITY">Maternity</option>
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>Daily Charge (INR)</Label>
                <Input type="number" step="0.01" value={dailyCharge} onChange={(e) => setDailyCharge(e.target.value)} />
              </div>
            </div>
            {editBed && editBed.status !== "OCCUPIED" && (
              <div className="space-y-1">
                <Label>Status</Label>
                <SelectField value={bedStatus} onChange={(e) => setBedStatus(e.target.value)}>
                  <option value="AVAILABLE">Available</option>
                  <option value="CLEANING">Cleaning</option>
                  <option value="MAINTENANCE">Maintenance</option>
                </SelectField>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setBedModalOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!bedWardId || !bedNumber || !roomNumber || saveBedMutation.isPending}
                onClick={() => saveBedMutation.mutate()}
              >
                Save Bed
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

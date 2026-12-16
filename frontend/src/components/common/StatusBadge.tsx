import { Badge } from "@/components/ui/badge";

const STATUS_MAP: Record<
  string,
  { label: string; variant: "default" | "secondary" | "success" | "warning" | "destructive" | "neutral" | "purple" }
> = {
  // Appointments
  BOOKED: { label: "Booked", variant: "default" },
  CONFIRMED: { label: "Confirmed", variant: "secondary" },
  CHECKED_IN: { label: "Checked In", variant: "purple" },
  COMPLETED: { label: "Completed", variant: "success" },
  CANCELLED: { label: "Cancelled", variant: "destructive" },
  // Admissions
  ADMITTED: { label: "Admitted", variant: "warning" },
  DISCHARGED: { label: "Discharged", variant: "success" },
  // Beds
  AVAILABLE: { label: "Available", variant: "success" },
  OCCUPIED: { label: "Occupied", variant: "destructive" },
  CLEANING: { label: "Cleaning", variant: "warning" },
  MAINTENANCE: { label: "Maintenance", variant: "neutral" },
  // Billing
  UNPAID: { label: "Unpaid", variant: "destructive" },
  PARTIALLY_PAID: { label: "Partially Paid", variant: "warning" },
  PAID: { label: "Paid", variant: "success" },
  // Discharge
  ADMIN_OVERRIDE: { label: "Admin Override", variant: "warning" },
  // Lab
  ORDERED: { label: "Ordered", variant: "default" },
  SAMPLE_COLLECTED: { label: "Sample Collected", variant: "secondary" },
  IN_PROGRESS: { label: "In Progress", variant: "warning" },
  // Priorities
  ROUTINE: { label: "Routine", variant: "neutral" },
  URGENT: { label: "Urgent", variant: "warning" },
  STAT: { label: "STAT", variant: "destructive" },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_MAP[status] || { label: status.replace(/_/g, " "), variant: "neutral" as const };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

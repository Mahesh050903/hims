import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CreditCard, FilePlus2, Plus, Printer, Receipt, Search, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { admissionsApi, billingApi, patientsApi } from "@/services/himsApi";
import { Bill, BillCategory } from "@/types";
import { extractErrorMessage, formatCurrency, formatDate, formatDateTime } from "@/utils/format";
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

interface DraftItem {
  category: BillCategory;
  description: string;
  quantity: number;
  unit_price: string;
}

export function BillingPage() {
  const { hasRole } = useAuth();
  const canBill = hasRole("ADMIN", "BILLING");
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedBillId, setSelectedBillId] = useState<number | null>(null);
  const [payBill, setPayBill] = useState<Bill | null>(null);

  // Create Bill state
  const [patientId, setPatientId] = useState("");
  const [admissionId, setAdmissionId] = useState("");
  const [discount, setDiscount] = useState("0");
  const [tax, setTax] = useState("0");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([
    { category: "ROOM_BED", description: "Room / Bed Charges", quantity: 1, unit_price: "1500" },
  ]);

  // Add Item state on existing bill
  const [newItemCat, setNewItemCat] = useState<BillCategory>("PROCEDURE");
  const [newItemDesc, setNewItemDesc] = useState("");
  const [newItemQty, setNewItemQty] = useState("1");
  const [newItemPrice, setNewItemPrice] = useState("");

  // Record Payment state
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState("UPI");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["bills", page, search, statusFilter],
    queryFn: () =>
      billingApi.listBills({
        page,
        ...(search ? { search } : {}),
        ...(statusFilter ? { payment_status: statusFilter } : {}),
      }),
  });

  const { data: activeBill } = useQuery({
    queryKey: ["bill-detail", selectedBillId],
    queryFn: () => billingApi.getBill(selectedBillId!),
    enabled: Boolean(selectedBillId),
  });

  const { data: patientsData } = useQuery({
    queryKey: ["patients-bill"],
    queryFn: () => patientsApi.list({ page_size: 100 }),
    enabled: createOpen,
  });

  const { data: admissionsData } = useQuery({
    queryKey: ["admissions-bill", patientId],
    queryFn: () => admissionsApi.list({ patient: patientId || undefined, page_size: 50 }),
    enabled: createOpen,
  });

  const createBillMutation = useMutation({
    mutationFn: () =>
      billingApi.createBill({
        patient: Number(patientId),
        admission: admissionId ? Number(admissionId) : null,
        discount: Number(discount || 0),
        tax: Number(tax || 0),
        initial_items: draftItems.filter((it) => it.description.trim()),
      }),
    onSuccess: (b) => {
      toast.success(`Generated bill ${b.bill_number}`);
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setCreateOpen(false);
      setPatientId("");
      setAdmissionId("");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const addItemMutation = useMutation({
    mutationFn: () =>
      billingApi.addItem(selectedBillId!, {
        category: newItemCat,
        description: newItemDesc,
        quantity: Number(newItemQty || 1),
        unit_price: Number(newItemPrice || 0),
      }),
    onSuccess: () => {
      toast.success("Charge added to invoice");
      queryClient.invalidateQueries({ queryKey: ["bill-detail", selectedBillId] });
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setNewItemDesc("");
      setNewItemPrice("");
      setNewItemQty("1");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const deleteItemMutation = useMutation({
    mutationFn: (itemId: number) => billingApi.deleteItem(selectedBillId!, itemId),
    onSuccess: () => {
      toast.success("Line item removed");
      queryClient.invalidateQueries({ queryKey: ["bill-detail", selectedBillId] });
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: () =>
      billingApi.recordPayment({
        bill: payBill!.id,
        amount: payAmount,
        payment_mode: payMode,
        transaction_reference: payRef,
        notes: payNotes,
      }),
    onSuccess: (pay) => {
      toast.success(`Payment ${pay.payment_number} recorded (${formatCurrency(pay.amount)})`);
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      queryClient.invalidateQueries({ queryKey: ["bill-detail", payBill!.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      setPayBill(null);
      setPayAmount("");
      setPayRef("");
      setPayNotes("");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const openPayModal = (bill: Bill) => {
    setPayBill(bill);
    setPayAmount(String(bill.outstanding_balance));
    setPayMode("UPI");
    setPayRef("");
    setPayNotes("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Billing &amp; Payments</h1>
          <p className="text-xs text-slate-500">
            Itemized hospital invoices, Decimal tax/discount calculation, and payment collection
          </p>
        </div>
        {canBill && (
          <Button onClick={() => setCreateOpen(true)}>
            <FilePlus2 className="h-4 w-4" /> Create Bill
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
              placeholder="Search bill #, patient name, UHID, admission #..."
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
            <option value="">All Payment Statuses</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="PAID">Paid</option>
          </SelectField>
        </CardContent>
      </Card>

      {/* Bills Table */}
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
              <EmptyState title="No bills found" />
            </div>
          ) : (
            <>
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bill #</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Grand Total</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Outstanding</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.results.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell className="font-mono text-xs font-semibold">{b.bill_number}</TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{b.patient_name}</div>
                          <div className="text-[11px] text-slate-400">
                            {b.patient_uhid} {b.admission_number ? `• ${b.admission_number}` : "• OPD"}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">{formatDate(b.bill_date)}</TableCell>
                        <TableCell className="text-xs font-semibold">
                          {formatCurrency(b.grand_total)}
                        </TableCell>
                        <TableCell className="text-xs text-emerald-700">
                          {formatCurrency(b.total_paid)}
                        </TableCell>
                        <TableCell className="text-xs font-semibold text-red-600">
                          {formatCurrency(b.outstanding_balance)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={b.payment_status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedBillId(b.id)}
                            >
                              <Receipt className="h-3.5 w-3.5" /> Invoice
                            </Button>
                            {canBill && b.payment_status !== "PAID" && (
                              <Button size="sm" onClick={() => openPayModal(b)}>
                                <CreditCard className="h-3.5 w-3.5" /> Pay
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

      {/* Create Bill Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Generate Itemized Bill</DialogTitle>
            <DialogDescription>
              Create an OPD or IPD bill with line items, discount, and tax.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Patient *</Label>
                <SelectField
                  value={patientId}
                  onChange={(e) => {
                    setPatientId(e.target.value);
                    setAdmissionId("");
                  }}
                >
                  <option value="">Select Patient</option>
                  {patientsData?.results.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.uhid} — {p.full_name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>IPD Admission (Optional)</Label>
                <SelectField value={admissionId} onChange={(e) => setAdmissionId(e.target.value)}>
                  <option value="">OPD / No Admission</option>
                  {admissionsData?.results.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.admission_number} — {a.patient_name} ({a.status})
                    </option>
                  ))}
                </SelectField>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Bill Items</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDraftItems((prev) => [
                      ...prev,
                      { category: "OTHER", description: "", quantity: 1, unit_price: "0" },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add Item
                </Button>
              </div>
              {draftItems.map((it, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-5">
                  <SelectField
                    value={it.category}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, category: e.target.value as BillCategory } : row
                        )
                      )
                    }
                  >
                    <option value="CONSULTATION">Consultation</option>
                    <option value="ROOM_BED">Room / Bed</option>
                    <option value="PROCEDURE">Procedure</option>
                    <option value="LABORATORY">Laboratory</option>
                    <option value="PHARMACY">Pharmacy</option>
                    <option value="OTHER">Other</option>
                  </SelectField>
                  <Input
                    className="sm:col-span-2"
                    placeholder="Description"
                    value={it.description}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row))
                      )
                    }
                  />
                  <Input
                    type="number"
                    min={1}
                    placeholder="Qty"
                    value={it.quantity}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, quantity: Number(e.target.value || 1) } : row
                        )
                      )
                    }
                  />
                  <div className="flex gap-1">
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="Price"
                      value={it.unit_price}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, unit_price: e.target.value } : row))
                        )
                      }
                    />
                    {draftItems.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Discount (INR)</Label>
                <Input type="number" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Tax (INR)</Label>
                <Input type="number" min={0} step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!patientId || createBillMutation.isPending}
                onClick={() => createBillMutation.mutate()}
              >
                {createBillMutation.isPending ? "Generating..." : "Create Bill"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Invoice / Bill Detail Modal */}
      <Dialog open={Boolean(selectedBillId)} onOpenChange={(o) => !o && setSelectedBillId(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>Invoice {activeBill?.bill_number}</span>
              {activeBill && <StatusBadge status={activeBill.payment_status} />}
            </DialogTitle>
            <DialogDescription>
              {activeBill?.patient_name} ({activeBill?.patient_uhid}) • Date:{" "}
              {formatDate(activeBill?.bill_date)}
            </DialogDescription>
          </DialogHeader>

          {activeBill && (
            <div className="space-y-4">
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Qty</TableHead>
                      <TableHead>Unit Price</TableHead>
                      <TableHead>Total</TableHead>
                      {canBill && activeBill.payment_status !== "PAID" && <TableHead />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeBill.items.map((it) => (
                      <TableRow key={it.id}>
                        <TableCell className="text-xs font-medium">{it.category}</TableCell>
                        <TableCell className="text-xs">{it.description}</TableCell>
                        <TableCell className="text-xs">{it.quantity}</TableCell>
                        <TableCell className="text-xs">{formatCurrency(it.unit_price)}</TableCell>
                        <TableCell className="text-xs font-semibold">
                          {formatCurrency(it.total_price)}
                        </TableCell>
                        {canBill && activeBill.payment_status !== "PAID" && (
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteItemMutation.mutate(it.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-500" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableWrapper>

              {/* Add Item Inline */}
              {canBill && activeBill.payment_status !== "PAID" && (
                <div className="no-print grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-6">
                  <SelectField
                    value={newItemCat}
                    onChange={(e) => setNewItemCat(e.target.value as BillCategory)}
                  >
                    <option value="CONSULTATION">Consultation</option>
                    <option value="ROOM_BED">Room/Bed</option>
                    <option value="PROCEDURE">Procedure</option>
                    <option value="LABORATORY">Laboratory</option>
                    <option value="PHARMACY">Pharmacy</option>
                    <option value="OTHER">Other</option>
                  </SelectField>
                  <Input
                    className="sm:col-span-2"
                    placeholder="Charge description"
                    value={newItemDesc}
                    onChange={(e) => setNewItemDesc(e.target.value)}
                  />
                  <Input
                    type="number"
                    min={1}
                    placeholder="Qty"
                    value={newItemQty}
                    onChange={(e) => setNewItemQty(e.target.value)}
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="Unit price"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                  />
                  <Button
                    size="sm"
                    disabled={!newItemDesc || !newItemPrice || addItemMutation.isPending}
                    onClick={() => addItemMutation.mutate()}
                  >
                    Add Charge
                  </Button>
                </div>
              )}

              {/* Totals Summary */}
              <div className="grid gap-4 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="font-semibold text-slate-800">Payments Recorded</div>
                  {activeBill.payments.length === 0 ? (
                    <p className="text-slate-400">No payments yet</p>
                  ) : (
                    activeBill.payments.map((p) => (
                      <div key={p.id} className="flex justify-between text-slate-600">
                        <span>
                          {p.payment_number} ({p.payment_mode}) • {formatDateTime(p.payment_date)}
                        </span>
                        <span className="font-medium text-emerald-700">
                          {formatCurrency(p.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div className="space-y-1.5 sm:text-right">
                  <div>Subtotal: {formatCurrency(activeBill.subtotal)}</div>
                  <div>Discount: - {formatCurrency(activeBill.discount)}</div>
                  <div>Tax: + {formatCurrency(activeBill.tax)}</div>
                  <div className="text-sm font-bold text-slate-900">
                    Grand Total: {formatCurrency(activeBill.grand_total)}
                  </div>
                  <div className="text-emerald-700">
                    Total Paid: {formatCurrency(activeBill.total_paid)}
                  </div>
                  <div className="text-sm font-bold text-red-600">
                    Outstanding Balance: {formatCurrency(activeBill.outstanding_balance)}
                  </div>
                </div>
              </div>

              <div className="no-print flex justify-end gap-2">
                <Button variant="outline" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print Invoice
                </Button>
                {canBill && activeBill.payment_status !== "PAID" && (
                  <Button onClick={() => openPayModal(activeBill)}>
                    <CreditCard className="h-4 w-4" /> Record Payment
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Record Payment Modal */}
      <Dialog open={Boolean(payBill)} onOpenChange={(o) => !o && setPayBill(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Payment — {payBill?.bill_number}</DialogTitle>
            <DialogDescription>
              Outstanding Balance: <strong>{formatCurrency(payBill?.outstanding_balance)}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Payment Amount (INR) *</Label>
              <Input
                type="number"
                step="0.01"
                max={payBill?.outstanding_balance}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Payment Mode *</Label>
              <SelectField value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </SelectField>
            </div>
            <div className="space-y-1">
              <Label>Transaction Reference</Label>
              <Input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="UPI ID / Card Auth / Ref #"
              />
            </div>
            <div className="space-y-1">
              <Label>Notes</Label>
              <Input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setPayBill(null)}>
                Cancel
              </Button>
              <Button
                disabled={!payAmount || Number(payAmount) <= 0 || recordPaymentMutation.isPending}
                onClick={() => recordPaymentMutation.mutate()}
              >
                {recordPaymentMutation.isPending ? "Processing..." : "Record Payment"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

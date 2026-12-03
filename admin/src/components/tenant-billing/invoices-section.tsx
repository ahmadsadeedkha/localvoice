import { useMutation } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { useApi } from "@/lib/api";
import {
  formatCredits,
  formatDate,
  formatMoney,
  formatPeriod,
  type Invoice,
} from "@/lib/billing";
import { InvoiceStatusBadge } from "./invoice-status-badge";

/** Invoice table with per-row actions: price, mark paid, void. */
export function InvoicesSection({
  invoices,
  loading,
  onPrice,
  onPay,
  onChanged,
}: {
  invoices: Invoice[];
  loading: boolean;
  onPrice: (invoice: Invoice) => void;
  onPay: (invoice: Invoice) => void;
  onChanged: () => void;
}) {
  const api = useApi();

  const voidInvoice = useMutation({
    mutationFn: (invoiceId: string) =>
      api<Invoice>(`/admin/invoices/${invoiceId}/void`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Invoice voided");
      onChanged();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const columns: Column<Invoice>[] = [
    {
      key: "period",
      header: "Period",
      cell: (i) => (
        <span className="font-medium">{formatPeriod(i.periodStart)}</span>
      ),
    },
    {
      key: "credits",
      header: "Credits used",
      className: "tabular-nums",
      cell: (i) => formatCredits(i.creditsUsed),
    },
    {
      key: "amount",
      header: "Amount",
      className: "tabular-nums",
      cell: (i) => formatMoney(i.amount, i.currency),
    },
    { key: "due", header: "Due", cell: (i) => formatDate(i.dueAt) },
    {
      key: "status",
      header: "Status",
      cell: (i) => <InvoiceStatusBadge invoice={i} />,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (i) =>
        i.status !== "open" ? null : (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => onPrice(i)}>
              {i.needsPricing ? "Set price" : "Re-price"}
            </Button>
            <Button
              size="sm"
              disabled={i.needsPricing}
              title={i.needsPricing ? "Price this invoice first" : undefined}
              onClick={() => onPay(i)}
            >
              Mark paid
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={voidInvoice.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Void the ${formatPeriod(i.periodStart)} invoice? This cannot be undone.`,
                  )
                ) {
                  voidInvoice.mutate(i.id);
                }
              }}
            >
              Void
            </Button>
          </div>
        ),
    },
  ];

  return (
    <>
      <h2 className="mt-8 mb-3 text-lg font-semibold">Invoices</h2>
      <DataTable
        columns={columns}
        rows={invoices}
        getRowId={(i) => i.id}
        loading={loading}
        empty={
          <EmptyState
            icon={Receipt}
            title="No invoices yet"
            description="Postpaid businesses are invoiced on the 1st for the previous month. You can also generate one by hand."
          />
        }
      />
    </>
  );
}

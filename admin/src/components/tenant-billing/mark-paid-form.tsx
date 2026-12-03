import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useApi } from "@/lib/api";
import { formatMoney, formatPeriod, type Invoice } from "@/lib/billing";
import { Field } from "./field";

export function MarkPaidForm({
  invoice,
  onDone,
}: {
  invoice: Invoice;
  onDone: () => void;
}) {
  const api = useApi();
  const [reference, setReference] = useState("");

  const pay = useMutation({
    mutationFn: () =>
      api<Invoice>(`/admin/invoices/${invoice.id}/paid`, {
        method: "POST",
        body: JSON.stringify(
          reference.trim() ? { reference: reference.trim() } : {},
        ),
      }),
    onSuccess: () => {
      toast.success("Payment recorded");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        pay.mutate();
      }}
      className="grid gap-4"
    >
      <DialogHeader>
        <DialogTitle>Record payment</DialogTitle>
        <DialogDescription>
          {formatPeriod(invoice.periodStart)} ·{" "}
          {formatMoney(invoice.amount, invoice.currency)}. The credits used on
          this invoice are restored to the wallet, and any invoice block is
          lifted if nothing else is overdue.
        </DialogDescription>
      </DialogHeader>
      <Field
        label="Payment reference (optional)"
        hint="Bank transfer ID, receipt number…"
      >
        <Input
          autoFocus
          maxLength={150}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={pay.isPending}>
          {pay.isPending ? "Saving…" : "Mark as paid"}
        </Button>
      </DialogFooter>
    </form>
  );
}

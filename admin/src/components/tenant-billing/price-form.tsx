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
import {
  formatCredits,
  formatPeriod,
  type Invoice,
  type TenantBilling,
} from "@/lib/billing";
import { Field } from "./field";
import { num } from "./form-utils";

export function PriceForm({
  invoice,
  defaults,
  onDone,
}: {
  invoice: Invoice;
  defaults: TenantBilling;
  onDone: () => void;
}) {
  const api = useApi();
  const [price, setPrice] = useState(
    (invoice.pricePerCredit ?? defaults.pricePerCredit)?.toString() ?? "",
  );
  const [currency, setCurrency] = useState(
    invoice.currency ?? defaults.currency ?? "",
  );

  const setInvoicePrice = useMutation({
    mutationFn: (body: { pricePerCredit: number; currency: string }) =>
      api<Invoice>(`/admin/invoices/${invoice.id}/price`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Invoice priced");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = num(price);
    const c = currency.trim().toUpperCase();
    if (!Number.isFinite(p) || p <= 0)
      return void toast.error("Price must be a positive number");
    if (!/^[A-Z]{3}$/.test(c))
      return void toast.error("Currency must be a 3-letter code");
    setInvoicePrice.mutate({ pricePerCredit: p, currency: c });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>
          {invoice.needsPricing ? "Set price" : "Re-price invoice"}
        </DialogTitle>
        <DialogDescription>
          {formatPeriod(invoice.periodStart)} ·{" "}
          {formatCredits(invoice.creditsUsed)} used.
          {invoice.needsPricing &&
            " Pricing restarts the payment window and notifies the business."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Price per credit">
          <Input
            autoFocus
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>
        <Field label="Currency">
          <Input
            maxLength={3}
            className="uppercase"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          />
        </Field>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={setInvoicePrice.isPending}>
          {setInvoicePrice.isPending ? "Saving…" : "Save price"}
        </Button>
      </DialogFooter>
    </form>
  );
}

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useApi } from "@/lib/api";
import type { BillingMode, TenantBilling } from "@/lib/billing";
import { Field } from "./field";
import { num, selectClass } from "./form-utils";

export function SettingsCard({
  tenantId,
  wallet: w,
  onSaved,
}: {
  tenantId: string;
  wallet: TenantBilling;
  onSaved: () => void;
}) {
  const api = useApi();
  const [mode, setMode] = useState<BillingMode>(w.billingMode);
  const [limit, setLimit] = useState(String(w.creditLimit));
  const [price, setPrice] = useState(w.pricePerCredit?.toString() ?? "");
  const [currency, setCurrency] = useState(w.currency ?? "");
  const [dueDays, setDueDays] = useState(String(w.invoiceDueDays));
  const [threshold, setThreshold] = useState(String(w.lowBalanceThreshold));

  const save = useMutation({
    mutationFn: (patch: Record<string, unknown>) =>
      api(`/admin/tenants/${tenantId}/billing`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      toast.success("Billing settings saved");
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const patch: Record<string, unknown> = {};

    if (mode !== w.billingMode) patch.billingMode = mode;

    if (mode === "postpaid") {
      const l = num(limit);
      if (!Number.isFinite(l) || l <= 0)
        return void toast.error("Postpaid needs a credit limit above 0");
      if (l !== w.creditLimit) patch.creditLimit = l;
    }

    const p = price.trim() === "" ? null : num(price);
    if (p !== null && (!Number.isFinite(p) || p <= 0))
      return void toast.error("Price must be a positive number");
    if (p !== w.pricePerCredit) patch.pricePerCredit = p;

    const c = currency.trim().toUpperCase() || null;
    if (c !== null && !/^[A-Z]{3}$/.test(c))
      return void toast.error("Currency must be a 3-letter code, e.g. USD");
    if (c !== w.currency) patch.currency = c;

    const d = num(dueDays);
    if (!Number.isInteger(d) || d < 1 || d > 60)
      return void toast.error("Due days must be a whole number from 1 to 60");
    if (d !== w.invoiceDueDays) patch.invoiceDueDays = d;

    const t = num(threshold);
    if (!Number.isFinite(t))
      return void toast.error("Low-balance threshold must be a number");
    if (t !== w.lowBalanceThreshold) patch.lowBalanceThreshold = t;

    if (Object.keys(patch).length === 0)
      return void toast.message("No changes to save");
    save.mutate(patch);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Billing settings</CardTitle>
        <CardDescription>
          Prepaid businesses spend credits they bought. Postpaid businesses can
          go negative up to their limit and are invoiced monthly.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={submit}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <Field label="Billing mode">
            <select
              className={selectClass}
              value={mode}
              onChange={(e) => setMode(e.target.value as BillingMode)}
            >
              <option value="prepaid">Prepaid</option>
              <option value="postpaid">Postpaid</option>
            </select>
          </Field>
          <Field
            label="Credit limit"
            hint={mode === "prepaid" ? "Prepaid never has a limit" : undefined}
          >
            <Input
              inputMode="decimal"
              value={mode === "prepaid" ? "0" : limit}
              disabled={mode === "prepaid"}
              onChange={(e) => setLimit(e.target.value)}
            />
          </Field>
          <Field
            label="Low-balance alert at"
            hint="Credits. Negative for postpaid."
          >
            <Input
              inputMode="decimal"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </Field>
          <Field label="Price per credit">
            <Input
              inputMode="decimal"
              placeholder="e.g. 0.12"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </Field>
          <Field label="Currency" hint="3-letter code, e.g. USD or PKR">
            <Input
              maxLength={3}
              className="uppercase"
              placeholder="USD"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            />
          </Field>
          <Field label="Invoice due after (days)">
            <Input
              inputMode="numeric"
              value={dueDays}
              onChange={(e) => setDueDays(e.target.value)}
            />
          </Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save settings"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

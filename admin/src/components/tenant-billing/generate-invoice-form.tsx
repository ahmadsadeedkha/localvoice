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
import { lastCompletedMonth } from "@/lib/billing";
import { Field } from "./field";
import { num } from "./form-utils";

export function GenerateForm({
  tenantId,
  onDone,
}: {
  tenantId: string;
  onDone: () => void;
}) {
  const api = useApi();
  const last = lastCompletedMonth();
  const [year, setYear] = useState(String(last.year));
  const [month, setMonth] = useState(String(last.month));

  const generate = useMutation({
    mutationFn: (body: { year: number; month: number }) =>
      api<{ created: boolean; reason?: string }>(
        `/admin/tenants/${tenantId}/invoices`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    onSuccess: (r) => {
      if (r.created) toast.success("Invoice created");
      else
        toast.message(r.reason ?? "An invoice already exists for that month");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const y = num(year);
    const m = num(month);
    if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12)
      return void toast.error("Enter a valid year and month (1–12)");
    generate.mutate({ year: y, month: m });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Generate invoice</DialogTitle>
        <DialogDescription>
          Bills a completed UTC month for a postpaid business. Safe to repeat:
          one invoice per month.
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Year">
          <Input
            inputMode="numeric"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </Field>
        <Field label="Month (1–12)">
          <Input
            inputMode="numeric"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </Field>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={generate.isPending}>
          {generate.isPending ? "Generating…" : "Generate"}
        </Button>
      </DialogFooter>
    </form>
  );
}

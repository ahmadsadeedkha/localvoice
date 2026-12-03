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
import { Field } from "./field";
import { num, selectClass } from "./form-utils";

export function AddCreditsForm({
  tenantId,
  onDone,
}: {
  tenantId: string;
  onDone: () => void;
}) {
  const api = useApi();
  const [credits, setCredits] = useState("");
  const [type, setType] = useState<"grant" | "adjustment">("grant");
  const [note, setNote] = useState("");

  const add = useMutation({
    mutationFn: (body: { credits: number; type: string; note: string }) =>
      api(`/admin/tenants/${tenantId}/credits`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Credits added");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = num(credits);
    if (!Number.isFinite(n) || n <= 0 || n > 100000)
      return void toast.error("Enter credits between 0.01 and 100,000");
    if (note.trim().length < 3)
      return void toast.error("Add a short note explaining why");
    add.mutate({ credits: Math.round(n * 100) / 100, type, note: note.trim() });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Add credits</DialogTitle>
        <DialogDescription>
          Every manual change is recorded in the ledger with your note.
        </DialogDescription>
      </DialogHeader>
      <Field label="Credits">
        <Input
          autoFocus
          inputMode="decimal"
          value={credits}
          onChange={(e) => setCredits(e.target.value)}
        />
      </Field>
      <Field
        label="Type"
        hint="Grant = promotional funds. Adjustment = correction."
      >
        <select
          className={selectClass}
          value={type}
          onChange={(e) => setType(e.target.value as "grant" | "adjustment")}
        >
          <option value="grant">Grant</option>
          <option value="adjustment">Adjustment</option>
        </select>
      </Field>
      <Field label="Note">
        <Input
          maxLength={200}
          placeholder="Why are you adding these?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={add.isPending}>
          {add.isPending ? "Adding…" : "Add credits"}
        </Button>
      </DialogFooter>
    </form>
  );
}

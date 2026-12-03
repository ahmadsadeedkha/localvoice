import { Badge } from "@/components/ui/badge";
import type { Invoice } from "@/lib/billing";
import { cn } from "@/lib/utils";

export function InvoiceStatusBadge({ invoice }: { invoice: Invoice }) {
  let label = "Open";
  let style = "bg-info-soft text-info";
  if (invoice.status === "paid") {
    label = "Paid";
    style = "bg-success-soft text-success";
  } else if (invoice.status === "void") {
    label = "Void";
    style = "bg-muted text-muted-foreground";
  } else if (invoice.needsPricing) {
    label = "Needs pricing";
    style = "bg-warning-soft text-warning";
  } else if (invoice.overdue) {
    label = "Overdue";
    style = "bg-destructive-soft text-destructive";
  }
  return (
    <Badge variant="outline" className={cn("border-transparent", style)}>
      {label}
    </Badge>
  );
}

import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  blockedLabel,
  formatCredits,
  formatMoney,
  type TenantBilling,
} from "@/lib/billing";
import { cn } from "@/lib/utils";

function Stat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Warning banners and the four headline numbers for a tenant's wallet. */
export function BillingSummary({
  wallet: w,
  unpricedCount,
}: {
  wallet: TenantBilling | undefined;
  unpricedCount: number;
}) {
  return (
    <>
      {w?.blockedReason && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive-soft p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <strong>{blockedLabel[w.blockedReason]}.</strong> Inbound calls are
            currently blocked for this business.
          </p>
        </div>
      )}

      {unpricedCount > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft p-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            {unpricedCount} open invoice{unpricedCount > 1 ? "s" : ""} need a
            price before they can be paid or enforced.
          </p>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {!w ? (
          Array.from({ length: 4 }).map((_, n) => (
            <Skeleton key={n} className="h-24 rounded-xl" />
          ))
        ) : (
          <>
            <Stat label="Mode">
              <Badge variant="outline" className="capitalize">
                {w.billingMode}
              </Badge>
            </Stat>
            <Stat label="Balance">
              <span
                className={cn(
                  "text-2xl font-semibold tabular-nums",
                  w.balanceCredits < 0 && "text-destructive",
                )}
              >
                {formatCredits(w.balanceCredits)}
              </span>
            </Stat>
            <Stat label="Credit limit">
              <span className="text-2xl font-semibold tabular-nums">
                {w.billingMode === "postpaid"
                  ? formatCredits(w.creditLimit)
                  : "—"}
              </span>
            </Stat>
            <Stat label="Price per credit">
              <span className="text-2xl font-semibold tabular-nums">
                {formatMoney(w.pricePerCredit, w.currency)}
              </span>
            </Stat>
          </>
        )}
      </div>
    </>
  );
}

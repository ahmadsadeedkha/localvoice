import { useState } from "react";
import { Link, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useApi } from "@/lib/api";
import type { Invoice, TenantBilling } from "@/lib/billing";
import { AddCreditsForm } from "@/components/tenant-billing/add-credits-form";
import { BillingSummary } from "@/components/tenant-billing/billing-summary";
import { GenerateForm } from "@/components/tenant-billing/generate-invoice-form";
import { InvoicesSection } from "@/components/tenant-billing/invoices-section";
import { LedgerSection } from "@/components/tenant-billing/ledger-section";
import { MarkPaidForm } from "@/components/tenant-billing/mark-paid-form";
import { PriceForm } from "@/components/tenant-billing/price-form";
import { SettingsCard } from "@/components/tenant-billing/settings-card";

export function TenantBillingPage() {
  const { id = "" } = useParams();
  const api = useApi();
  const queryClient = useQueryClient();

  const billing = useQuery({
    queryKey: ["tenant-billing", id],
    queryFn: () => api<TenantBilling>(`/admin/tenants/${id}/billing`),
  });
  const invoices = useQuery({
    queryKey: ["tenant-invoices", id],
    queryFn: () => api<{ items: Invoice[] }>(`/admin/tenants/${id}/invoices`),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["tenant-billing", id] });
    queryClient.invalidateQueries({ queryKey: ["tenant-invoices", id] });
    queryClient.invalidateQueries({ queryKey: ["needs-pricing"] });
    queryClient.invalidateQueries({ queryKey: ["tenant-ledger", id] });
  };

  const [creditsOpen, setCreditsOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [pricing, setPricing] = useState<Invoice | null>(null);

  if (billing.error) {
    return (
      <EmptyState
        icon={Receipt}
        title="Could not load billing"
        description={billing.error.message}
        action={
          <Button variant="outline" onClick={() => billing.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  const w = billing.data;
  const items = invoices.data?.items ?? [];
  const unpricedCount = items.filter(
    (i) => i.status === "open" && i.needsPricing,
  ).length;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link to="/tenants">
          <ArrowLeft className="size-4" aria-hidden /> Tenants
        </Link>
      </Button>

      <PageHeader
        title={w ? `${w.tenantName} billing` : "Billing"}
        description="Credits, billing mode and invoices for this business."
        actions={
          <>
            <Button variant="outline" onClick={() => setGenerateOpen(true)}>
              Generate invoice
            </Button>
            <Button onClick={() => setCreditsOpen(true)}>Add funds</Button>
          </>
        }
      />

      <BillingSummary wallet={w} unpricedCount={unpricedCount} />

      {w && (
        <SettingsCard
          key={JSON.stringify(w)}
          tenantId={id}
          wallet={w}
          onSaved={refresh}
        />
      )}

      <InvoicesSection
        invoices={items}
        loading={invoices.isLoading}
        onPrice={setPricing}
        onPay={setPaying}
        onChanged={refresh}
      />

      <LedgerSection tenantId={id} />

      <Dialog open={creditsOpen} onOpenChange={setCreditsOpen}>
        <DialogContent>
          {creditsOpen && (
            <AddCreditsForm
              tenantId={id}
              onDone={() => {
                setCreditsOpen(false);
                refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
        <DialogContent>
          {generateOpen && (
            <GenerateForm
              tenantId={id}
              onDone={() => {
                setGenerateOpen(false);
                refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!paying} onOpenChange={(o) => !o && setPaying(null)}>
        <DialogContent>
          {paying && (
            <MarkPaidForm
              invoice={paying}
              onDone={() => {
                setPaying(null);
                refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!pricing} onOpenChange={(o) => !o && setPricing(null)}>
        <DialogContent>
          {pricing && w && (
            <PriceForm
              invoice={pricing}
              defaults={w}
              onDone={() => {
                setPricing(null);
                refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

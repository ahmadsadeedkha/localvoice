import { useState } from "react";
import { Link, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Phone } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useApi } from "@/lib/api";
import { formatDate } from "@/lib/billing";
import { cn } from "@/lib/utils";

type PhoneNumber = {
  id: string;
  e164: string;
  provider: "telnyx" | "retell";
  createdAt: string;
};
type NumbersResponse = { tenantName: string; items: PhoneNumber[] };

const E164 = /^\+[1-9]\d{6,14}$/;
const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function TenantNumbersPage() {
  const { id } = useParams();
  const api = useApi();
  const queryClient = useQueryClient();
  const queryKey = ["tenant-numbers", id];

  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => api<NumbersResponse>(`/admin/tenants/${id}/numbers`),
  });

  const [raw, setRaw] = useState("");
  const [provider, setProvider] = useState<"telnyx" | "retell">("telnyx");
  const e164 = raw.replace(/[\s().-]/g, "");
  const valid = E164.test(e164);

  const add = useMutation({
    mutationFn: () =>
      api<PhoneNumber>(`/admin/tenants/${id}/numbers`, {
        method: "POST",
        body: JSON.stringify({ e164, provider }),
      }),
    onSuccess: () => {
      toast.success(`${e164} assigned`);
      setRaw("");
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (numberId: string) =>
      api(`/admin/tenants/${id}/numbers/${numberId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Number removed");
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const columns: Column<PhoneNumber>[] = [
    {
      key: "number",
      header: "Number",
      cell: (n) => <span className="font-mono">{n.e164}</span>,
    },
    {
      key: "provider",
      header: "Provider",
      cell: (n) => (
        <Badge
          variant="outline"
          className={cn(
            "border-transparent capitalize",
            n.provider === "telnyx"
              ? "bg-info-soft text-info"
              : "bg-muted text-muted-foreground",
          )}
        >
          {n.provider}
        </Badge>
      ),
    },
    { key: "added", header: "Added", cell: (n) => formatDate(n.createdAt) },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (n) => (
        <Button
          size="sm"
          variant="outline"
          disabled={remove.isPending}
          onClick={() => {
            if (
              window.confirm(
                `Remove ${n.e164}? Calls to it will no longer reach this business.`,
              )
            ) {
              remove.mutate(n.id);
            }
          }}
        >
          Remove
        </Button>
      ),
    },
  ];

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
        <Link to="/tenants">
          <ArrowLeft className="size-4" aria-hidden /> Tenants
        </Link>
      </Button>

      <PageHeader
        title={data ? `${data.tenantName} phone numbers` : "Phone numbers"}
        description="Calls to these numbers are answered by this business's agent."
      />

      {error ? (
        <EmptyState
          icon={Phone}
          title="Could not load phone numbers"
          description={error.message}
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Assign a number</CardTitle>
              <CardDescription>
                The number must also be imported in Retell, with its inbound
                webhook URL set to{" "}
                <span className="font-mono">
                  {import.meta.env.VITE_API_URL}/webhooks/retell-inbound
                </span>
                . Choose Telnyx for numbers bought on Telnyx, so their per-call
                cost is billed.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid max-w-md gap-3">
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Phone number</span>
                <Input
                  value={raw}
                  onChange={(e) => setRaw(e.target.value)}
                  placeholder="+1 512 555 0142"
                />
                {raw !== "" && !valid && (
                  <span className="text-xs text-destructive">
                    Use international format starting with +, for example
                    +15125550142.
                  </span>
                )}
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Provider</span>
                <select
                  className={selectClass}
                  value={provider}
                  onChange={(e) =>
                    setProvider(e.target.value as "telnyx" | "retell")
                  }
                >
                  <option value="telnyx">Telnyx</option>
                  <option value="retell">Retell</option>
                </select>
              </label>
              <div>
                <Button
                  disabled={!valid || add.isPending}
                  onClick={() => add.mutate()}
                >
                  {add.isPending ? "Assigning…" : "Assign number"}
                </Button>
              </div>
            </CardContent>
          </Card>

          <DataTable
            columns={columns}
            rows={data?.items ?? []}
            getRowId={(n) => n.id}
            loading={isLoading}
            empty={
              <EmptyState
                icon={Phone}
                title="No numbers yet"
                description="Assign a number above so callers can reach this business."
              />
            }
          />
        </div>
      )}
    </>
  );
}

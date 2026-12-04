import { keys } from "@/lib/queryKeys";
import { moveStatus } from "@/lib/repos/statusGuard";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { operationsRepo } from "@/lib/repos/operations";
import { rows } from "@/lib/repos/rows";
import { PageHeader } from "@/components/AppShell";
import { Del, QuickAdd, Table } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { money } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authenticated/service-plans")({
  head: () => ({ meta: [{ title: "Service plans — Mr Trady" }] }),
  component: Plans,
});

function Plans() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: [keys.plans], queryFn: async () => unwrap(await operationsRepo.servicePlans()) });
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.plans] });
  return (
    <>
      <PageHeader
        title="Service plans"
        subtitle="Maintenance contracts. Each visit creates a job (and an invoice when priced) automatically."
        actions={<Button variant="outline" onClick={async () => { const r = await operationsRepo.generateServiceVisits(); if (r.error) toast.error(r.error.message); else toast.success(`${r.data} visit(s) created`); refresh(); }}>Create due visits now</Button>}
      />
      <div className="space-y-4 p-6">
        <QuickAdd
          fields={[["client_id", "Client", "client"], ["name", "Plan name"], ["job_title", "Visit job title"], ["price", "Price per visit", "number"], ["every", "Every", "number"], ["unit", "Unit", [["week", "weeks"], ["month", "months"]]], ["next_visit", "First visit", "date"]]}
          onAdd={async (r) => {
            if (!r.client_id || !r.name) { toast.error("Client and plan name required"); return; }
            const { error } = await rows("service_plans").insert({ client_id: r.client_id, name: r.name!, job_title: r.job_title ?? r.name!, price: Number(r.price ?? 0), every: Number(r.every ?? 3), unit: r.unit ?? "month", next_visit: r.next_visit ?? format(new Date(), "yyyy-MM-dd") });
            if (error) toast.error(error.message); refresh();
          }}
        />
        <Table
          head={["Client", "Plan", "Visit", "Price", "Frequency", "Next visit", "Active", ""]}
          rows={data.map((p) => [p.clients?.name, p.name, p.job_title, money(p.price), `Every ${p.every} ${p.unit}${p.every > 1 ? "s" : ""}`, format(new Date(p.next_visit), "d MMM yyyy"),
            <Switch key="a" checked={p.status === "active"} onCheckedChange={async (v) => { try { await moveStatus("service_plan", p.id, p.status, v ? "active" : "paused"); refresh(); } catch (e) { toast.error((e as Error).message); } }} />,
            <Del key="d" onClick={async () => { await rows("service_plans").remove(p.id); refresh(); }} />])}
        />
      </div>
    </>
  );
}

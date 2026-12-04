import { rows } from "@/lib/repos/rows";
import { businessRepo } from "@/lib/repos/business";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Del, QuickAdd, Table } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Pager } from "@/components/Pager";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { money } from "@mrtrady/domain/money";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@/compat/server-fn";
import { startMembershipBilling } from "@/lib/hub.functions";

export const Route = createFileRoute("/_authenticated/memberships")({
  head: () => ({ meta: [{ title: "Memberships — Mr Trady" }] }),
  component: Memberships,
});

function Memberships() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [onlyActive, setOnlyActive] = useState(false);
  const pg = usePagedQuery("memberships", { q, onlyActive }, (a, b) => {
    return businessRepo.membershipsPage({ q, onlyActive }, a, b);
  });
  const data = pg.rows;
  const { data: mrrRows = [] } = useQuery({ queryKey: [keys.memberships, "mrr"], queryFn: async () => unwrap(await businessRepo.activeMembershipPrices()) });
  const startBilling = useServerFn(startMembershipBilling);
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.memberships] });
  const mrr = mrrRows.reduce((s, m) => s + (m.interval === "year" ? Number(m.price) / 12 : Number(m.price)), 0);
  return (
    <>
      <PageHeader title="Memberships" subtitle={`Maintenance club plans with member discounts and included visits. Monthly recurring: ${money(mrr)}. "Card billing" emails the client a secure Stripe page to set up automatic payments (needs your Stripe keys).`} />
      <div className="space-y-4 p-6">
        <QuickAdd fields={[["client_id", "Client", "client"], ["name", "Plan"], ["price", "Price", "number"], ["interval", "Billed", [["month", "Monthly"], ["year", "Yearly"]]], ["discount_pct", "Member discount %", "number"], ["visits_included", "Visits / year", "number"]]}
          onAdd={async (r) => { if (!r.client_id || !r.name) { toast.error("Client and plan required"); return; } const { error } = await rows("memberships").insert({ client_id: r.client_id, name: r.name, price: Number(r.price ?? 0), interval: r.interval ?? "month", discount_pct: Number(r.discount_pct ?? 10), visits_included: Number(r.visits_included ?? 1) }); if (error) toast.error(error.message); refresh(); }} />
        <div className="flex flex-wrap gap-2"><Input aria-label="Search plans" placeholder="Search plan name" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 sm:max-w-xs" /><label className="flex items-center gap-2 text-sm"><Switch checked={onlyActive} onCheckedChange={setOnlyActive} /> Active only</label></div>
        <Table head={["Client", "Plan", "Price", "Discount", "Visits used", "Card billing", "Active", ""]} rows={data.map((m) => [m.clients?.name ?? "—", m.name, `${money(m.price)} / ${m.interval}`, `${m.discount_pct}%`,
          <div key="v" className="flex items-center gap-2">{m.visits_used} / {m.visits_included}<Button size="sm" variant="outline" onClick={async () => { await rows("memberships").update(m.id, { visits_used: m.visits_used + 1 }); refresh(); }}>+1</Button></div>,
          m.stripe_subscription ? <span key="b" className="text-xs text-success">Automatic{m.last_billed ? ` · last ${m.last_billed}` : ""}</span> : <Button key="b" size="sm" variant="outline" onClick={async () => { const r = await startBilling({ data: { membershipId: m.id } }); if (!r.url) { toast.error(r.reason ?? "Could not start"); return; } await navigator.clipboard.writeText(r.url).catch(() => {}); toast.success("Payment set-up link emailed to the client and copied"); }}>Start card billing</Button>,
          <Switch key="a" checked={m.active} onCheckedChange={async (v) => { await rows("memberships").update(m.id, { active: v }); refresh(); }} />,
          <Del key="d" onClick={async () => { await rows("memberships").remove(m.id); refresh(); }} />])} />
        <Pager {...pg} />
      </div>
    </>
  );
}

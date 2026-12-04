import { backOfficeRepo } from "@/lib/repos/backOffice";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Table } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { isLowStock } from "@mrtrady/domain/accounting";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authenticated/inventory")({
  head: () => ({ meta: [{ title: "Inventory — Mr Trady" }] }),
  component: Inventory,
});

function Inventory() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const pg = usePagedQuery("items", { inv: true, search }, (a, b) => {
    return backOfficeRepo.stockItemsPage(search, a, b);
  });
  const mp = usePagedQuery("stock-moves", {}, (a, b) => backOfficeRepo.stockMovesPage(a, b));
  const moves = mp.rows;
  // Low-stock warning covers every tracked item, not just the visible page.
  const { data: tracked = [] } = useQuery({ queryKey: [keys.items, "tracked"], queryFn: async () => unwrap(await backOfficeRepo.trackedItems()) });
  const [adj, setAdj] = useState<Record<string, string>>({});
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.items] }); qc.invalidateQueries({ queryKey: [keys.stockMoves] }); };
  const mats = pg.rows;
  const low = tracked.filter((i) => isLowStock(i));

  async function adjust(id: string, reason: string) {
    const n = Number(adj[id]);
    if (!n) return;
    const { error } = await backOfficeRepo.adjustStock(id, n, reason);
    if (error) { toast.error(error.message); return; }
    setAdj({ ...adj, [id]: "" }); refresh();
  }

  return (
    <>
      <PageHeader title="Inventory" subtitle="Tracked items are deducted automatically when added to invoices." />
      <div className="space-y-4 p-6">
        {low.length > 0 && <div className="rounded-lg border border-destructive bg-destructive/10 p-3 text-sm"><b>Low stock:</b> {low.map((i) => `${i.name} (${i.stock_qty})`).join(", ")}</div>}
        <Input aria-label="Search stock" placeholder="Search items…" className="max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <Table head={["Item", "Track", "In stock", "Reorder at", "Adjust"]} rows={mats.map((i) => [
          i.name,
          <Switch key="t" checked={i.track_stock} onCheckedChange={async (v) => { await backOfficeRepo.updateItem(i.id, { track_stock: v }); refresh(); }} />,
          <span key="s" className={isLowStock(i) ? "font-bold text-destructive" : ""}>{Number(i.stock_qty)}</span>,
          <Input key="r" type="number" className="w-24" defaultValue={Number(i.reorder_level)} onBlur={async (e) => { await backOfficeRepo.updateItem(i.id, { reorder_level: Number(e.target.value) }); refresh(); }} />,
          <div key="a" className="flex gap-1"><Input type="number" placeholder="+/- qty" className="w-24" value={adj[i.id] ?? ""} onChange={(e) => setAdj({ ...adj, [i.id]: e.target.value })} /><Button size="sm" variant="outline" onClick={() => adjust(i.id, Number(adj[i.id]) > 0 ? "stock received" : "adjustment")}>Apply</Button></div>,
        ])} />
        <Pager {...pg} />
        <h3 className="font-semibold">Stock history</h3>
        <Table head={["When", "Item", "Change", "Reason"]} rows={moves.map((m) => [format(new Date(m.created_at), "d MMM h:mm a"), m.items?.name, Number(m.change) > 0 ? `+${m.change}` : m.change, m.reason])} />
        <Pager {...mp} />
      </div>
    </>
  );
}

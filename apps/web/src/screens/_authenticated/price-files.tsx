import { createFileRoute } from "@/compat/router";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { operationsRepo } from "@/lib/repos/operations";
import { rows as tableRows } from "@/lib/repos/rows";
import { PageHeader } from "@/components/AppShell";
import { Table } from "@/components/Kit";
import { money } from "@mrtrady/domain/money";
import { parsePriceFile, sellFromCost, type PriceRow } from "@/lib/phase5";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/price-files")({
  head: () => ({ meta: [{ title: "Wholesaler price files — Mr Trady" }] }),
  component: PriceFiles,
});

const SUPPLIERS = ["Reece", "Tradelink", "Middy's", "Lawrence & Hanson", "Rexel", "Bunnings Trade", "Other"];

function PriceFiles() {
  const [supplier, setSupplier] = useState("Reece");
  const [markup, setMarkup] = useState(30);
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [busy, setBusy] = useState(false);
  async function load(f: File) {
    try { const r = parsePriceFile(await f.text()); setRows(r); toast.success(`${r.length} products read`); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function apply() {
    setBusy(true);
    const { data: existing } = await operationsRepo.supplierItems(supplier);
    const bySku = new Map((existing ?? []).map((i) => [i.sku, i]));
    let updated = 0, added = 0;
    const inserts = [];
    for (const r of rows) {
      const ex = bySku.get(r.code);
      const m = ex?.markup_pct != null ? Number(ex.markup_pct) : markup;
      if (ex) { await tableRows("items").update(ex.id, { cost_price: r.cost, unit_price: sellFromCost(r.cost, m) }); updated++; }
      else { inserts.push({ name: r.name, sku: r.code, supplier, cost_price: r.cost, unit_price: sellFromCost(r.cost, markup), kind: "material", category: supplier }); added++; }
    }
    for (let i = 0; i < inserts.length; i += 500) { const { error } = await tableRows("items").insert(inserts.slice(i, i + 500)); if (error) { toast.error(error.message); break; } }
    setBusy(false); toast.success(`${updated} prices updated, ${added} products added`); setRows([]);
  }
  return (
    <>
      <PageHeader title="Wholesaler price files" subtitle="Upload your trade price file (CSV) from Reece, Tradelink, Middy's, L&H, Rexel or Bunnings Trade. Cost prices update and sell prices are recalculated with your markup." />
      <div className="space-y-4 p-6">
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
          <label className="text-xs text-muted-foreground">Supplier<select className="block h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={supplier} onChange={(e) => setSupplier(e.target.value)}>{SUPPLIERS.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="text-xs text-muted-foreground">Markup %<Input type="number" className="w-24" value={markup} onChange={(e) => setMarkup(Number(e.target.value))} /></label>
          <label className="text-xs text-muted-foreground">CSV file<Input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} /></label>
          <Button disabled={!rows.length || busy} onClick={apply}>{busy ? "Updating…" : `Apply ${rows.length} products`}</Button>
        </div>
        <p className="text-xs text-muted-foreground">The file needs a product code column (e.g. "Product Code", "SKU") and a price column (e.g. "Nett Price", "Trade Price"). Items keep their own markup if you set one.</p>
        <Table head={["Code", "Product", "Cost", "Sell"]} rows={rows.slice(0, 200).map((r) => [r.code, r.name, money(r.cost), money(sellFromCost(r.cost, markup))])} />
      </div>
    </>
  );
}

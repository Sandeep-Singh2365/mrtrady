import { coreRepo } from "@/lib/repos/core";
import { keys } from "@/lib/queryKeys";
import { CustomFields } from "@/components/CustomFields";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { createFileRoute } from "@/compat/router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { PageHeader } from "@/components/AppShell";
import { useItems } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Star } from "lucide-react";

export const Route = createFileRoute("/_authenticated/items")({
  head: () => ({ meta: [{ title: "Price list — Mr Trady" }, { name: "description", content: "Manage items for your trade business in Mr Trady." }, { property: "og:title", content: "Price list — Mr Trady" }, { property: "og:description", content: "Manage items for your trade business." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Items,
});

function Items() {
  const [q, setQ] = useState("");
  const pg = usePagedQuery("items", { q }, (a, b) => {
    return coreRepo.itemsPage(q, a, b);
  });
  const items = pg.rows;
  const qc = useQueryClient();
  const [f, setF] = useState({ name: "", kind: "material", unit_price: "" });
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.items] });
  const upd = async (id: string, p: TablesUpdate<"items">) => {
    const { error } = await coreRepo.updateItem(id, p);
    if (error) toast.error(error.message);
    refresh();
  };
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await coreRepo.createItem(f);
    if (error) { toast.error(error.message); return; }
    setF({ name: "", kind: "material", unit_price: "" });
    refresh();
  }
  return (
    <>
      <PageHeader title="Price list" subtitle="Reusable labour, materials and services for quotes & invoices" />
      <div className="space-y-4 p-4 sm:p-6">
        <form onSubmit={add} className="grid grid-cols-2 gap-2 rounded-lg border bg-card p-3 sm:flex sm:flex-wrap">
          <Input required placeholder="Item name" className="col-span-2 sm:flex-1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            <option value="material">Material</option><option value="labour">Labour</option><option value="service">Service</option>
          </select>
          <Input required type="number" step="0.01" placeholder="Price" className="sm:w-32" value={f.unit_price} onChange={(e) => setF({ ...f, unit_price: e.target.value })} />
          <Button className="col-span-2 sm:col-span-1">Add item</Button>
        </form>
        <Input aria-label="Search price list" placeholder="Search items or category" className="sm:max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} />
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <ul className="space-y-3 md:hidden">
          {items.map((i) => (
            <li key={i.id} className="rounded-lg border bg-card p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0 space-y-1">
                  <Input aria-label="Item name" className="font-medium" defaultValue={i.name} onBlur={(e) => e.target.value !== i.name && upd(i.id, { name: e.target.value })} />
                  <div className="text-xs capitalize text-muted-foreground">{i.kind}{i.category ? ` · ${i.category}` : ""}</div>
                </div>
                <button type="button" aria-label={i.is_favourite ? "Remove from favourites" : "Add to favourites"} aria-pressed={i.is_favourite} onClick={() => upd(i.id, { is_favourite: !i.is_favourite })} className="grid h-10 w-10 shrink-0 place-items-center rounded-md border"><Star className={`h-4 w-4 ${i.is_favourite ? "fill-current text-warning" : "text-muted-foreground"}`} /></button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1"><span className="text-muted-foreground">Price (ex GST)</span><Input type="number" step="0.01" defaultValue={i.unit_price} onBlur={(e) => upd(i.id, { unit_price: Number(e.target.value) })} /></label>
                <label className="space-y-1"><span className="text-muted-foreground">Cost</span><Input type="number" step="0.01" defaultValue={i.cost_price} onBlur={(e) => upd(i.id, { cost_price: Number(e.target.value) })} /></label>
                <label className="space-y-1"><span className="text-muted-foreground">Category</span><Input placeholder="—" defaultValue={i.category ?? ""} onBlur={(e) => e.target.value !== (i.category ?? "") && upd(i.id, { category: e.target.value || null })} /></label>
                <label className="space-y-1"><span className="text-muted-foreground">Minutes</span><Input type="number" min="0" placeholder="—" defaultValue={i.duration_minutes ?? ""} onBlur={(e) => upd(i.id, { duration_minutes: e.target.value ? Number(e.target.value) : null })} /></label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                <label className="flex items-center gap-2"><Switch checked={i.active} onCheckedChange={(v) => upd(i.id, { active: v })} />Active</label>
                <label className="flex items-center gap-2"><Switch checked={i.bookable} onCheckedChange={(v) => upd(i.id, { bookable: v })} />Online booking</label>
                <span className="text-xs text-muted-foreground">Markup {Number(i.cost_price) > 0 ? `${Math.round(((Number(i.unit_price) - Number(i.cost_price)) / Number(i.cost_price)) * 100)}%` : "—"}</span>
              </div>
              <details className="mt-2"><summary className="cursor-pointer text-xs text-muted-foreground">Extra fields</summary><div className="pt-2"><CustomFields entity="item" id={i.id} values={i.custom_values as Record<string, unknown>} /></div></details>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr><th className="px-3 py-2">Fav</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Cost</th><th className="px-3 py-2">Price (ex tax)</th><th className="px-3 py-2">Markup</th><th className="px-3 py-2">Mins</th><th className="px-3 py-2">Online</th><th className="px-3 py-2">Active</th></tr>
            </thead>
            <tbody className="divide-y">
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="px-3 py-2"><button type="button" aria-label={i.is_favourite ? "Remove from favourites" : "Add to favourites"} aria-pressed={i.is_favourite} onClick={() => upd(i.id, { is_favourite: !i.is_favourite })} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><Star className={`h-4 w-4 ${i.is_favourite ? "fill-current text-warning" : "text-muted-foreground"}`} /></button></td>
                  <td className="min-w-48 px-3 py-2"><Input defaultValue={i.name} onBlur={(e) => e.target.value !== i.name && upd(i.id, { name: e.target.value })} /><details className="mt-1"><summary className="cursor-pointer text-xs text-muted-foreground">Extra fields</summary><div className="pt-2"><CustomFields entity="item" id={i.id} values={i.custom_values as Record<string, unknown>} /></div></details></td>
                  <td className="px-3 py-2 capitalize">{i.kind}</td>
                  <td className="px-3 py-2"><Input className="w-28" placeholder="—" defaultValue={i.category ?? ""} onBlur={(e) => e.target.value !== (i.category ?? "") && upd(i.id, { category: e.target.value || null })} /></td>
                  <td className="px-3 py-2"><Input type="number" step="0.01" className="w-24" defaultValue={i.cost_price} onBlur={(e) => upd(i.id, { cost_price: Number(e.target.value) })} /></td>
                  <td className="px-3 py-2"><Input type="number" step="0.01" className="w-24" defaultValue={i.unit_price} onBlur={(e) => upd(i.id, { unit_price: Number(e.target.value) })} /></td>
                  <td className="px-3 py-2 text-muted-foreground">{Number(i.cost_price) > 0 ? `${Math.round(((Number(i.unit_price) - Number(i.cost_price)) / Number(i.cost_price)) * 100)}%` : "—"}</td>
                  <td className="px-3 py-2"><Input type="number" min="0" className="w-20" placeholder="—" defaultValue={i.duration_minutes ?? ""} onBlur={(e) => upd(i.id, { duration_minutes: e.target.value ? Number(e.target.value) : null })} /></td>
                  <td className="px-3 py-2"><Switch aria-label="Online booking" checked={i.bookable} onCheckedChange={(v) => upd(i.id, { bookable: v })} /></td>
                  <td className="px-3 py-2"><Switch aria-label="Active" checked={i.active} onCheckedChange={(v) => upd(i.id, { active: v })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager {...pg} />
      </div>
    </>
  );
}

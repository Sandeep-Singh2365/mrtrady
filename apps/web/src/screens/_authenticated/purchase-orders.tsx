import { listsRepo } from "@/lib/repos/lists";
import { keys } from "@/lib/queryKeys";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@/compat/router";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/Modal";
import { money } from "@mrtrady/domain/money";
import { unwrap } from "@/lib/data";
import { toast } from "@/lib/toast";
import { JobPicker } from "@/components/ClientPicker";
import { workflows, type DocumentLine } from "@/lib/repos/workflows";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { Pager } from "@/components/Pager";
import { MobileRow } from "@/components/MobileTable";

export const Route = createFileRoute("/_authenticated/purchase-orders")({
  head: () => ({ meta: [{ title: "Purchase orders — Mr Trady" }] }),
  component: PurchaseOrders,
});

type LineDraft = DocumentLine & { id?: string; description: string; qty: number; unit_cost: number };

function PurchaseOrders() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [job, setJob] = useState("");
  const [expected, setExpected] = useState("");
  const [notes, setNotes] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<LineDraft[]>([]);
  const [search, setSearch] = useState("");
  const pg = usePagedQuery("purchase-orders", { search }, (from, to) => {
    return listsRepo.purchaseOrdersPage(search, from, to);
  });
  const rows = pg.rows;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: [keys.purchaseOrders] });
    qc.invalidateQueries({ queryKey: [keys.bills] });
    qc.invalidateQueries({ queryKey: [keys.inventory] });
    qc.invalidateQueries({ queryKey: [keys.items] });
  };
  const total = (po: { po_lines: { qty: number; unit_cost: number }[] }) => money(po.po_lines.reduce((s, l) => s + Number(l.qty) * Number(l.unit_cost), 0));

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await workflows.createPurchaseOrder(supplier, job || null, expected || null, notes, []);
      setOpen(false); setSupplier(""); setJob(""); setExpected(""); setNotes(""); refresh(); toast.success("Purchase order created");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function action(id: string, kind: "send" | "receive" | "bill") {
    try {
      if (kind === "send") { await workflows.sendPurchaseOrder(id); toast.success("Purchase order sent"); }
      if (kind === "receive") { await workflows.receivePurchaseOrder(id); toast.success("Stock received and inventory updated"); }
      if (kind === "bill") { await workflows.billPurchaseOrder(id); toast.success("Supplier bill created"); }
      refresh();
    } catch (e) { toast.error((e as Error).message); }
  }
  async function saveLines() {
    if (!editing) return;
    try {
      await workflows.replaceLines("purchase_order", editing, draft);
      setEditing(null); refresh(); toast.success("Purchase order lines saved");
    } catch (e) { toast.error((e as Error).message); }
  }

  return <>
    <PageHeader title="Purchase orders" subtitle="Order materials from suppliers, receive stock, and match the supplier bill"
      actions={<><Input placeholder="PO number or notes…" className="w-48" value={search} onChange={(e) => setSearch(e.target.value)} /><Button onClick={() => setOpen(true)}>New purchase order</Button></>} />
    <div className="mt-4 px-4 sm:px-6">
      <div className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-sm hidden md:table"><thead><tr className="border-b bg-muted/40 text-left"><th className="p-3">PO</th><th className="p-3">Supplier</th><th className="p-3">Job</th><th className="p-3">Expected</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th><th className="p-3" /></tr></thead>
          <tbody>{rows.map((po) => <tr key={po.id} className="border-b last:border-0">
            <td className="p-3 font-medium">PO-{po.po_no}</td><td className="p-3">{po.suppliers?.name}</td>
            <td className="p-3">{po.job_id ? <Link className="text-primary hover:underline" to="/jobs/$id" params={{ id: po.job_id }}>#{po.jobs?.job_no} {po.jobs?.title}</Link> : "—"}</td>
            <td className="p-3">{po.expected_date}</td><td className="p-3 capitalize">{po.status}</td><td className="p-3 text-right">{total(po)}</td>
            <td className="p-3"><div className="flex flex-wrap justify-end gap-1">
              {po.status === "draft" && <><Button size="sm" variant="outline" onClick={() => { setEditing(po.id); setDraft(po.po_lines.map((l) => ({ id: l.id, description: l.description, qty: Number(l.qty), unit_cost: Number(l.unit_cost), item_id: l.item_id }))); }}>Edit lines</Button><Button size="sm" variant="outline" onClick={() => action(po.id, "send")}>Send{po.suppliers?.email ? " & email" : ""}</Button></>}
              {(po.status === "draft" || po.status === "sent") && <Button size="sm" onClick={() => action(po.id, "receive")}>Receive stock</Button>}
              {po.status === "received" && <Button size="sm" onClick={() => action(po.id, "bill")}>Create supplier bill</Button>}
              {po.bill_id && <Link to="/accounting" className="p-2 text-xs text-primary hover:underline">View bill</Link>}
            </div></td>
          </tr>)}</tbody></table>
        <div className="divide-y md:hidden">{rows.map((po) => <MobileRow key={po.id} title={`$PO-${po.po_no} · ${po.suppliers?.name ?? "Supplier"}`} subtitle={po.jobs?.title} meta={`${po.status} · ${total(po)}`} actions={<div className="flex flex-wrap gap-1">
          {po.status === "draft" && <><Button size="sm" variant="outline" onClick={() => { setEditing(po.id); setDraft(po.po_lines.map((l) => ({ id: l.id, description: l.description, qty: Number(l.qty), unit_cost: Number(l.unit_cost), item_id: l.item_id }))); }}>Edit lines</Button><Button size="sm" variant="outline" onClick={() => action(po.id, "send")}>Send</Button></>}
          {(po.status === "draft" || po.status === "sent") && <Button size="sm" onClick={() => action(po.id, "receive")}>Receive stock</Button>}
          {po.status === "received" && <Button size="sm" onClick={() => action(po.id, "bill")}>Create bill</Button>}
        </div>} />)}</div>
        {!pg.isLoading && !rows.length && <p className="p-6 text-center text-sm text-muted-foreground">No purchase orders found.</p>}
      </div>
      <Pager {...pg} />
    </div>

    <Modal open={open} onClose={() => setOpen(false)} title="New purchase order">
      <form onSubmit={create} className="space-y-3">
        <SupplierSelect value={supplier} onChange={setSupplier} />
        <div><label className="mb-1 block text-sm">Job (optional)</label><JobPicker value={job} onChange={setJob} /></div>
        <Input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
        <Input placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <p className="text-xs text-muted-foreground">Add all materials on the next step, then send or receive the order.</p>
        <Button type="submit" disabled={!supplier}>Create order</Button>
      </form>
    </Modal>
    <Modal open={!!editing} onClose={() => setEditing(null)} title="Purchase order lines">
      <div className="space-y-2">
        {draft.map((l, i) => <div key={l.id ?? i} className="grid grid-cols-[1fr_70px_90px_28px] gap-2">
          <Input value={l.description} onChange={(e) => setDraft((d) => d.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} />
          <Input aria-label="Quantity" type="number" min="0" step="0.01" value={l.qty} onChange={(e) => setDraft((d) => d.map((x, j) => j === i ? { ...x, qty: +e.target.value } : x))} />
          <Input aria-label="Unit cost" type="number" min="0" step="0.01" value={l.unit_cost} onChange={(e) => setDraft((d) => d.map((x, j) => j === i ? { ...x, unit_cost: +e.target.value } : x))} />
          <button aria-label="Remove line" className="text-destructive" onClick={() => setDraft((d) => d.filter((_, j) => j !== i))}>×</button>
        </div>)}
        <Button variant="outline" size="sm" onClick={() => setDraft((d) => [...d, { description: "", qty: 1, unit_cost: 0 }])}>Add line</Button>
        <div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={saveLines} disabled={!draft.length || draft.some((l) => !l.description.trim() || l.qty < 0 || l.unit_cost < 0)}>Save all lines</Button></div>
      </div>
    </Modal>
  </>;
}

function SupplierSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data = [] } = useQuery({ queryKey: [keys.suppliers], queryFn: async () => unwrap(await listsRepo.suppliers()) });
  return <select required className="h-10 w-full rounded-md border bg-background px-2" value={value} onChange={(e) => onChange(e.target.value)}><option value="">Select supplier…</option>{data.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>;
}

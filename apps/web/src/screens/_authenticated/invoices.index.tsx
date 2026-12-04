import { NewDocDialog } from "@/components/NewDocDialog";
import { coreRepo } from "@/lib/repos/core";
import { SavedFilters } from "@/components/SavedFilters";
import { Pager } from "@/components/Pager";
import { createFileRoute, Link, useNavigate } from "@/compat/router";
import { useState, useEffect } from "react";
import { format, isPast } from "date-fns";
import { toast } from "@/lib/toast";
import { ClientPicker, useClient } from "@/components/ClientPicker";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { useSettings } from "@/lib/data";
import { calcTotals, money } from "@mrtrady/domain/money";
import { readyToInvoice } from "@mrtrady/domain/accounting";
import { workflows } from "@/lib/repos/workflows";
import { invalidateFor } from "@/lib/queryKeys";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { BulkBar, SelectBox, useSelection } from "@/components/Bulk";
import { TagChips, TagFilter } from "@/components/Tags";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { usePagedQuery } from "@/lib/use-paged-query";
import { nextSort, sortParam, type Sort, type When } from "@mrtrady/domain/quickRanges";
import { SortHeader, WhenChips } from "@/components/SortHeader";
import { FirstRecord, ListState } from "@/components/ListState";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/invoices/")({
  validateSearch: (s: Record<string, unknown>): { new?: boolean | undefined } => ({ new: s["new"] === true || s["new"] === "true" ? true : undefined }),
  head: () => ({ meta: [{ title: "Invoices — Mr Trady" }, { name: "description", content: "Manage your trade business invoices in Mr Trady." }, { property: "og:title", content: "Invoices — Mr Trady" }, { property: "og:description", content: "Manage your trade business invoices." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Invoices,
});

function Invoices() {
  const navigate = useNavigate();
  const { data: settings } = useSettings();
  const [client, setClient] = useState("");
  const qc = useQueryClient();
  const selection = useSelection();
  const [tag, setTag] = useState("");
  const [archived, setArchived] = useState(false);
  const [q, setQ] = useState("");
  const [when, setWhen] = useState<When | undefined>(undefined);
  const [sort, setSort] = useState<Sort | undefined>(undefined);
  const onSort = (col: string) => setSort(nextSort(sort, col));
  const pg = usePagedQuery("invoices", { archived, tag, q, when, sort: sortParam(sort) }, (a, b) => {
    return coreRepo.invoicesPage({ archived, tag, q, when, sort }, a, b);
  });
  const invoices = pg.rows;

  const quickNew = Route.useSearch().new;
  const [newOpen, setNewOpen] = useState(!!quickNew);
  useEffect(() => { if (quickNew) setNewOpen(true); }, [quickNew]);
  async function create(forClient: string = client) {
    if (!forClient) { setNewOpen(true); return; }
    const due = new Date(Date.now() + (settings?.payment_terms_days ?? 14) * 86400000);
    const r = await coreRepo.createInvoice({ client_id: forClient, tax_rate: settings?.tax_rate ?? 10, due_date: format(due, "yyyy-MM-dd") });
    if (r.error) { toast.error(r.error.message); return; }
    navigate({ to: "/invoices/$id", params: { id: r.data.id } });
  }

  async function batchInvoice() {
    const res = await coreRepo.uninvoicedCompleted();
    if (res.error) { toast.error(res.error.message); return; }
    const ready = readyToInvoice(res.data ?? [], new Set<string>());
    if (!ready.length) { toast.info("No completed jobs waiting for an invoice"); return; }
    if (!confirm(`Create draft invoices for ${ready.length} completed job(s)?`)) return;
    // Each job is invoiced in its own transaction, so a failure never leaves a half-made invoice.
    let made = 0;
    for (const j of ready) {
      try { await workflows.invoiceJob(j.id, settings?.payment_terms_days); made++; }
      catch (e) { toast.error(`Job ${j.title}: ${(e as Error).message}`); }
    }
    invalidateFor(qc, "invoice", {});
    invalidateFor(qc, "job", {});
    if (made < ready.length) { toast.info(`${made} of ${ready.length} invoice(s) created`); return; }
    toast.success(`${ready.length} draft invoice(s) created`);
    qc.invalidateQueries();
  }


  return (
    <>
      <NewDocDialog key={String(newOpen)} open={newOpen} onClose={() => { setNewOpen(false); if (quickNew) navigate({ to: "/invoices", search: {} }); }} kind="invoice" initialClient={client} onCreate={(id) => create(id)} />
      <PageHeader
        title="Invoices"
        subtitle={`${pg.total} matching invoices`}
        actions={
          <>
            <ClientPicker allowCreate={false} className="w-48" placeholder="Client…" value={client} onChange={(id) => setClient(id)} />
            <Button onClick={() => setNewOpen(true)}>New invoice</Button>
            <Button variant="outline" onClick={batchInvoice}>Batch invoice completed jobs</Button>
          </>
        }
      />
      <div className="space-y-3 p-6">
        <WhenChips value={when} options={[["today", "Due today"], ["week", "Due this week"], ["next_week", "Due next week"], ["overdue", "Overdue"]] as [When, string][]} onChange={setWhen} />
        <SavedFilters list="invoices" current={{ client: client || undefined, tag: tag || undefined, archived: archived || undefined }} onApply={(p) => { setClient(String(p["client"] ?? "")); setTag(String(p["tag"] ?? "")); setArchived(!!p["archived"]); }} />
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Search invoices" placeholder="Search invoice number" className="max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} />
          <TagFilter value={tag} onChange={setTag} />
          <Button size="sm" variant={archived ? "default" : "outline"} onClick={() => setArchived(!archived)}>{archived ? "Showing archived" : "Archived"}</Button>
        </div>
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <FirstRecord show={!pg.isLoading && !pg.error && invoices.length === 0 && !q && !tag && !archived} title="No invoices yet" hint="Invoices are created from finished jobs or accepted quotes — or start one here." action="+ Create your first invoice" onAction={() => setNewOpen(true)} />
        <BulkBar table="invoices" rows={invoices} selection={selection} queryKey="invoices" statuses={([["draft","Draft"],["sent","Sent"],["paid","Paid"],["void","Void"]] as [string, string][]).map(([value, label]) => ({ value, label }))} />
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="stack-table w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr><th className="w-8 px-4 py-2"><SelectBox label="Select all" checked={invoices.length > 0 && invoices.every((x) => selection.has(x.id))} onChange={(v) => selection.setAll(invoices.map((x) => x.id), v)} /></th><SortHeader label="Invoice" col="invoice_no" sort={sort} onSort={onSort} /><th className="px-4 py-2">Client</th><SortHeader label="Due" col="due_date" sort={sort} onSort={onSort} /><th className="px-4 py-2 text-right">Total</th><SortHeader label="Status" col="status" sort={sort} onSort={onSort} /></tr>
            </thead>
            <tbody className="divide-y">
              {pg.rows.map((i) => {
                const overdue = i.status === "sent" && i.due_date && isPast(new Date(i.due_date));
                return (
                  <tr key={i.id} className="hover:bg-muted/50">
                  <td className="px-4 py-3"><SelectBox label="Select row" checked={selection.has(i.id)} onChange={() => selection.toggle(i.id)} /></td>
                    <td className="px-4 py-3"><Link to="/invoices/$id" params={{ id: i.id }} className="font-medium hover:text-primary">{settings?.invoice_prefix}{i.invoice_no}</Link> <TagChips tags={i.tags} /></td>
                    <td className="px-4 py-3">{i.clients?.name}</td>
                    <td className="px-4 py-3">{i.due_date ? format(new Date(i.due_date), "d MMM yyyy") : "—"}</td>
                    <td className="px-4 py-3 text-right">{money(calcTotals(i.invoice_lines, i.tax_rate, i.discount).total)}</td>
                    <td className="px-4 py-3"><StatusPill status={overdue ? "overdue" : i.status} /></td>
                  </tr>
                );
              })}
              {!pg.isLoading && !pg.error && invoices.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No invoices yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager {...pg} />
      </div>
    </>
  );
}

import { NewDocDialog } from "@/components/NewDocDialog";
import { listsRepo } from "@/lib/repos/lists";
import { SavedFilters } from "@/components/SavedFilters";
import { Pager } from "@/components/Pager";
import { createFileRoute, Link, useNavigate } from "@/compat/router";
import { useState, useEffect } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { ClientPicker, useClient } from "@/components/ClientPicker";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { useSettings } from "@/lib/data";
import { calcTotals, money } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { BulkBar, SelectBox, useSelection } from "@/components/Bulk";
import { TagChips, TagFilter } from "@/components/Tags";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { usePagedQuery } from "@/lib/use-paged-query";
import { nextSort, sortParam, type Sort, type When } from "@mrtrady/domain/quickRanges";
import { SortHeader, WhenChips } from "@/components/SortHeader";
import { FirstRecord, ListState } from "@/components/ListState";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/quotes/")({
  validateSearch: (s: Record<string, unknown>): { new?: boolean | undefined } => ({ new: s["new"] === true || s["new"] === "true" ? true : undefined }),
  head: () => ({ meta: [{ title: "Quotes — Mr Trady" }, { name: "description", content: "Manage your trade business quotes in Mr Trady." }, { property: "og:title", content: "Quotes — Mr Trady" }, { property: "og:description", content: "Manage your trade business quotes." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Quotes,
});

function Quotes() {
  const navigate = useNavigate();
  const { data: settings } = useSettings();
  const [client, setClient] = useState("");
  const selection = useSelection();
  const [tag, setTag] = useState("");
  const [archived, setArchived] = useState(false);
  const [q, setQ] = useState("");
  const [when, setWhen] = useState<When | undefined>(undefined);
  const [sort, setSort] = useState<Sort | undefined>(undefined);
  const onSort = (col: string) => setSort(nextSort(sort, col));
  const pg = usePagedQuery("quotes", { archived, tag, q, when, sort: sortParam(sort) }, (a, b) => {
    return listsRepo.quotesPage({ archived, tag, q, when, sort }, a, b);
  });
  const quotes = pg.rows;

  const quickNew = Route.useSearch().new;
  const [newOpen, setNewOpen] = useState(!!quickNew);
  useEffect(() => { if (quickNew) setNewOpen(true); }, [quickNew]);
  async function create(forClient: string = client) {
    if (!forClient) { setNewOpen(true); return; }
    const r = await listsRepo.createQuote({ client_id: forClient, tax_rate: settings?.tax_rate ?? 10 });
    if (r.error) { toast.error(r.error.message); return; }
    navigate({ to: "/quotes/$id", params: { id: r.data.id } });
  }

  return (
    <>
      <NewDocDialog key={String(newOpen)} open={newOpen} onClose={() => { setNewOpen(false); if (quickNew) navigate({ to: "/quotes", search: {} }); }} kind="quote" initialClient={client} onCreate={(id) => create(id)} />
      <PageHeader
        title="Quotes"
        actions={
          <>
            <ClientPicker allowCreate={false} className="w-48" placeholder="Client…" value={client} onChange={(id) => setClient(id)} />
            <Button onClick={() => setNewOpen(true)}>New quote</Button>
          </>
        }
      />
      <div className="space-y-3 p-6">
        <WhenChips value={when} options={[["today", "Today"], ["week", "This week"], ["overdue", "Expired, no answer"]] as [When, string][]} onChange={setWhen} />
        <SavedFilters list="quotes" current={{ client: client || undefined, tag: tag || undefined, archived: archived || undefined }} onApply={(p) => { setClient(String(p["client"] ?? "")); setTag(String(p["tag"] ?? "")); setArchived(!!p["archived"]); }} />
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Search quotes" placeholder="Search quote title or number" className="max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} />
          <TagFilter value={tag} onChange={setTag} />
          <Button size="sm" variant={archived ? "default" : "outline"} onClick={() => setArchived(!archived)}>{archived ? "Showing archived" : "Archived"}</Button>
        </div>
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <FirstRecord show={!pg.isLoading && !pg.error && quotes.length === 0 && !q && !tag && !archived} title="No quotes yet" hint="Quote a client in a minute: pick lines from your price list and send a link they can accept online." action="+ Create your first quote" onAction={() => setNewOpen(true)} />
        <BulkBar table="quotes" rows={quotes} selection={selection} queryKey="quotes" statuses={([["draft","Draft"],["sent","Sent"],["accepted","Accepted"],["declined","Declined"]] as [string, string][]).map(([value, label]) => ({ value, label }))} />
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="stack-table w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr><th className="w-8 px-4 py-2"><SelectBox label="Select all" checked={quotes.length > 0 && quotes.every((x) => selection.has(x.id))} onChange={(v) => selection.setAll(quotes.map((x) => x.id), v)} /></th><SortHeader label="Quote" col="quote_no" sort={sort} onSort={onSort} /><th className="px-4 py-2">Client</th><SortHeader label="Date" col="issue_date" sort={sort} onSort={onSort} /><th className="px-4 py-2 text-right">Total</th><SortHeader label="Status" col="status" sort={sort} onSort={onSort} /></tr>
            </thead>
            <tbody className="divide-y">
              {pg.rows.map((q) => (
                <tr key={q.id} className="hover:bg-muted/50">
                  <td className="px-4 py-3"><SelectBox label="Select row" checked={selection.has(q.id)} onChange={() => selection.toggle(q.id)} /></td>
                  <td className="px-4 py-3"><Link to="/quotes/$id" params={{ id: q.id }} className="font-medium hover:text-primary">{settings?.quote_prefix}{q.quote_no} · {q.title}</Link> <TagChips tags={q.tags} /></td>
                  <td className="px-4 py-3">{q.clients?.name}</td>
                  <td className="px-4 py-3">{format(new Date(q.issue_date), "d MMM yyyy")}</td>
                  <td className="px-4 py-3 text-right">{money(calcTotals(q.quote_lines, q.tax_rate).total)}</td>
                  <td className="px-4 py-3"><StatusPill status={q.status} /></td>
                </tr>
              ))}
              {!pg.isLoading && !pg.error && quotes.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No quotes yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager {...pg} />
      </div>
    </>
  );
}

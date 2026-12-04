import { coreRepo } from "@/lib/repos/core";
import { listsRepo } from "@/lib/repos/lists";
import { unwrap } from "@/lib/data";
import { keys } from "@/lib/queryKeys";
import { SavedFilters } from "@/components/SavedFilters";
import { ContactActions } from "@/components/ContactActions";
import { MicButton } from "@/components/MicButton";
import { createFileRoute, Link, useNavigate } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { jobFormsRepo } from "@/lib/repos/fieldWork";
import { useState } from "react";
import { useDraft } from "@/lib/useDraft";
import { AddressInput } from "@/components/AddressInput";
import { nextSort, parseSort, sortParam, WHEN_LABEL, type When } from "@mrtrady/domain/quickRanges";
import { SortHeader, WhenChips } from "@/components/SortHeader";
import { JobsCalendarView, JobsMapView } from "@/components/JobsViews";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { ClientPicker, useClient } from "@/components/ClientPicker";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { useStaff, useSettings, logActivity, JOB_SELECT } from "@/lib/data";
import { jobServicesRepo, type ServiceLine } from "@/lib/repos/jobServices";
import { ServicePicker } from "@/components/ServicePicker";
import { DiscountInput, TotalsRows } from "@/components/PricingTotals";
import { Trash2 } from "lucide-react";
import { JOB_STATUSES, STATUS_LABEL, money, pricingSummary, type DiscountMode, type JobStatus } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BulkBar, SelectBox, useSelection } from "@/components/Bulk";
import { TagChips, TagFilter } from "@/components/Tags";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { usePagedQuery } from "@/lib/use-paged-query";
import { FirstRecord, ListState } from "@/components/ListState";
import { clientsRepo } from "@/lib/repos/clients";
import { schedulePresets, toLocalInput } from "@/lib/schedulePresets";
import { Pager } from "@/components/Pager";

export const Route = createFileRoute("/_authenticated/jobs/")({
  validateSearch: (s: Record<string, unknown>): { status?: string | undefined; q?: string | undefined; new?: boolean | undefined; when?: When | undefined; sort?: string | undefined; view?: "list" | "calendar" | "map" | undefined } => ({
    when: (Object.keys(WHEN_LABEL) as When[]).includes(s["when"] as When) ? (s["when"] as When) : undefined,
    sort: typeof s["sort"] === "string" ? (s["sort"] as string) : undefined,
    view: s["view"] === "calendar" || s["view"] === "map" ? s["view"] : undefined,
    status: (s["status"] as string) || undefined,
    q: (s["q"] as string) || undefined,
    new: s["new"] === true || s["new"] === "true" ? true : undefined,
  }),
  head: () => ({ meta: [{ title: "Jobs — Mr Trady" }, { name: "description", content: "Manage and schedule your trade jobs in Mr Trady." }, { property: "og:title", content: "Jobs — Mr Trady" }, { property: "og:description", content: "Manage and schedule your trade jobs." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: JobsPage,
});

function JobsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/jobs/" });
  const { data: staff = [] } = useStaff();
  const selection = useSelection();
  const [tag, setTag] = useState("");
  const [archived, setArchived] = useState(false);
  const sort = parseSort(search.sort);
  const pg = usePagedQuery("jobs", { archived, tag, status: search.status, q: search.q, when: search.when, sort: search.sort }, (a, b) =>
    listsRepo.jobsPage({ q: search.q ?? "", archived, status: search.status ?? "", tag, when: search.when, sort }, a, b));
  const onSort = (col: string) => navigate({ search: (p) => ({ ...p, sort: sortParam(nextSort(sort, col)) }) });
  const view = search.view ?? "list";
  const filtered = pg.rows;

  return (
    <>
      <PageHeader
        title="Jobs"
        subtitle={`${pg.total} matching jobs`}
        actions={<Button onClick={() => navigate({ search: (p) => ({ ...p, new: true }) })}>New job</Button>}
      />
      <div className="space-y-4 p-4 sm:p-6">
        <div className="grid grid-cols-3 gap-1 rounded-lg border bg-muted p-1 sm:inline-grid sm:w-auto" role="tablist" aria-label="View">
          {([["list", "List"], ["calendar", "Calendar"], ["map", "Map"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} onClick={() => navigate({ search: (p) => ({ ...p, view: k === "list" ? undefined : k }) })} className={`min-h-10 rounded-md px-4 text-sm font-medium ${view === k ? "bg-background shadow-sm" : "text-muted-foreground"}`}>{l}</button>)}
        </div>
        {view === "calendar" && <JobsCalendarView />}
        {view === "map" && <JobsMapView />}
        {view === "list" && <>
        <WhenChips value={search.when} options={Object.entries(WHEN_LABEL) as [When, string][]} onChange={(w) => navigate({ search: (p) => ({ ...p, when: w }) })} />
        <SavedFilters list="jobs" current={{ q: search.q, status: search.status, tag: tag || undefined, archived: archived || undefined }} onApply={(p) => { setTag(String(p["tag"] ?? "")); setArchived(!!p["archived"]); navigate({ search: (s) => ({ ...s, q: (p["q"] as string) || undefined, status: (p["status"] as never) || undefined }) }); }} />
        <div className="flex flex-wrap gap-2">
          <Input
            placeholder="Search jobs or clients"
            className="max-w-xs"
            value={search.q ?? ""}
            onChange={(e) => navigate({ search: (p) => ({ ...p, q: e.target.value || undefined }) })}
          />
          <TagFilter value={tag} onChange={setTag} />
          <Button size="sm" variant={archived ? "default" : "outline"} onClick={() => setArchived(!archived)}>{archived ? "Showing archived" : "Archived"}</Button>
          <div className="flex flex-wrap gap-1">
            {[undefined, ...JOB_STATUSES].map((s) => (
              <Button
                key={s ?? "all"}
                size="sm"
                variant={search.status === s ? "default" : "outline"}
                onClick={() => navigate({ search: (p) => ({ ...p, status: s }) })}
              >
                {s ? STATUS_LABEL[s] : "All"}
              </Button>
            ))}
          </div>
        </div>
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <FirstRecord show={!pg.isLoading && !pg.error && filtered.length === 0 && !search.q && !search.status && !tag && !archived} title="No jobs yet" hint="Create a job for a client — add the client right inside the form if they are new." action="+ Create your first job" onAction={() => navigate({ search: (p) => ({ ...p, new: true }) })} />
        <BulkBar table="jobs" rows={filtered} selection={selection} queryKey="jobs" staff={staff} statuses={JOB_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="stack-table w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-2"><SelectBox label="Select all" checked={filtered.length > 0 && filtered.every((j) => selection.has(j.id))} onChange={(v) => selection.setAll(filtered.map((j) => j.id), v)} /></th>
                <SortHeader label="Job" col="job_no" sort={sort} onSort={onSort} />
                <th className="px-4 py-2">Client / site</th>
                <SortHeader label="Scheduled" col="scheduled_start" sort={sort} onSort={onSort} />
                <th className="px-4 py-2">Staff</th>
                <SortHeader label="Status" col="status" sort={sort} onSort={onSort} />
              </tr>
            </thead>
            <tbody className="divide-y">
              {pg.rows.map((j) => (
                <tr key={j.id} className="hover:bg-muted/50">
                  <td className="px-4 py-3"><SelectBox label={`Select job ${j.job_no}`} checked={selection.has(j.id)} onChange={() => selection.toggle(j.id)} /></td>
                  <td className="px-4 py-3">
                    <Link to="/jobs/$id" params={{ id: j.id }} className="font-medium hover:text-primary">
                      #{j.job_no} {j.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {j.badges.map((b) => <span key={b} className="rounded bg-warning/25 px-1.5 text-[10px] font-semibold">{b}</span>)}
                      <TagChips tags={j.tags} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">{j.clients?.name}<ContactActions phone={j.clients?.phone} email={j.clients?.email} /></div>
                    <div className="text-xs text-muted-foreground">{j.client_sites?.address}</div>
                  </td>
                  <td className="px-4 py-3">
                    {j.scheduled_start ? format(new Date(j.scheduled_start), "EEE d MMM, h:mm a") : "—"}
                  </td>
                  <td className="px-4 py-3">{j.profiles?.full_name ?? "Unassigned"}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={j.status} label={STATUS_LABEL[j.status as JobStatus]} />
                  </td>
                </tr>
              ))}
              {!pg.isLoading && !pg.error && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    No jobs match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager {...pg} />
        </>}
      </div>
      {search.new && <NewJobDialog
        open={!!search.new}
        onClose={() => navigate({ search: (p) => ({ ...p, new: undefined }) })}
      />}
    </>
  );
}

export function NewJobDialog({
  open,
  onClose,
  clientId,
}: {
  open: boolean;
  onClose: () => void;
  clientId?: string;
}) {
  const { data: staff = [] } = useStaff();
  const { data: settings } = useSettings();
  const taxRate = Number(settings?.tax_rate ?? 10);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const blank = {
    client_id: clientId ?? "",
    site_id: "",
    title: "",
    description: "",
    status: "work_order",
    assigned_to: "",
    start: "",
    hours: "2",
    new_address: "",
    customer_notes: "",
    internal_note: "",
    deposit_method: "",
    form_ids: [] as string[],
  };
  // Everything typed is auto-saved as a draft (per user + business) until the job is created.
  const draft = useDraft(clientId ? `new-job:${clientId}` : "new-job", { f: blank, lines: [] as ServiceLine[], disc: { mode: "amount" as DiscountMode, value: 0 }, deposit: 0 }, { label: "New job", path: clientId ? undefined : "/jobs?new=true" });
  const { f, lines, disc, deposit } = draft.value;
  const setF = (u: typeof blank | ((x: typeof blank) => typeof blank)) => draft.setValue((v) => ({ ...v, f: typeof u === "function" ? u(v.f) : u }));
  const setLines = (u: ServiceLine[] | ((ls: ServiceLine[]) => ServiceLine[])) => draft.setValue((v) => ({ ...v, lines: typeof u === "function" ? u(v.lines) : u }));
  const setDisc = (nd: { mode: DiscountMode; value: number }) => draft.setValue((v) => ({ ...v, disc: nd }));
  const setDeposit = (n: number) => draft.setValue((v) => ({ ...v, deposit: n }));
  const [busy, setBusy] = useState(false);
  const { data: picked } = useClient(f.client_id);
  const sites = picked?.client_sites ?? [];
  const summary = pricingSummary(lines, taxRate, disc.mode, disc.value, deposit);
  const setLine = (i: number, patch: Partial<ServiceLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.client_id) { toast.error("Pick or add a client first"); return; }
    if (deposit > summary.total && summary.total > 0) { toast.error("Deposit is more than the job total"); return; }
    const start = f.start ? new Date(f.start) : null;
    setBusy(true);
    let data: { id: string };
    try {
      let siteId = f.site_id === "__new" ? "" : f.site_id || sites[0]?.id || "";
      if ((f.site_id === "__new" || !sites.length) && f.client_id && f.new_address.trim()) siteId = await clientsRepo.addSite(f.client_id, f.new_address);
      data = await jobServicesRepo.createJob({
        client_id: f.client_id, site_id: siteId || null, title: f.title || lines[0]?.description || "", description: f.description,
        status: f.status as "quote" | "work_order", assigned_to: f.assigned_to,
        scheduled_start: start?.toISOString() ?? null,
        scheduled_end: start ? new Date(start.getTime() + Number(f.hours) * 3600000).toISOString() : null,
        discount_type: disc.mode, discount_value: disc.value, deposit_amount: deposit, deposit_method: f.deposit_method,
        customer_notes: f.customer_notes,
        ...(f.form_ids.length ? { form_ids: f.form_ids } : {}),
      }, lines, f.internal_note);
    } catch (err) { toast.error(err); setBusy(false); return; }
    setBusy(false);
    qc.invalidateQueries({ queryKey: [keys.jobs] });
    toast.success("Job created");
    draft.clear();
    onClose();
    navigate({ to: "/jobs/$id", params: { id: data.id } });
  }

  const sel = "h-9 w-full rounded-md border bg-background px-2 text-sm";
  const formsQ = useQuery({ queryKey: [keys.forms, "pick"], enabled: open, queryFn: async () => unwrap(await jobFormsRepo.forms()) });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New job</DialogTitle>
        </DialogHeader>
        {draft.restored && <div className="flex items-center gap-2 rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-sm">Picked up where you left off.<button type="button" className="ml-auto font-medium text-primary underline" onClick={draft.clear}>Start fresh</button></div>}
        <form onSubmit={save} className="space-y-4">
          <fieldset className="space-y-3">
            <legend className="mb-1 text-xs font-semibold uppercase text-muted-foreground">1 · Client & site</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Client</Label>
                <ClientPicker value={f.client_id} onChange={(id) => setF({ ...f, client_id: id, site_id: "" })} />
              </div>
              <div className="space-y-1">
                <Label>Site</Label>
                <select className={sel} value={f.site_id} onChange={(e) => setF({ ...f, site_id: e.target.value })}>
                  {sites.map((s) => (<option key={s.id} value={s.id}>{s.label} — {s.address}</option>))}
                  <option value="__new">+ New site address</option>
                </select>
                {f.client_id && (f.site_id === "__new" || !sites.length) && (
                  <AddressInput ariaLabel="New site address" placeholder="Site address" value={f.new_address} onChange={(v) => setF((x) => ({ ...x, new_address: v }))} />
                )}
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-xs font-semibold uppercase text-muted-foreground">2 · What's the job</legend>
            <div className="space-y-1">
              <Label htmlFor="new-job-title">Job title</Label>
              <Input id="new-job-title" placeholder={lines[0]?.description ?? "e.g. Termite inspection"} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required={!lines.length} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="new-job-desc">Description</Label>
              <Textarea id="new-job-desc" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
              <MicButton label="Speak description" onText={(t) => setF((x) => ({ ...x, description: x.description ? `${x.description} ${t}` : t }))} />
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-xs font-semibold uppercase text-muted-foreground">3 · Services & pricing</legend>
            <ServicePicker onPick={(l) => setLines((ls) => [...ls, { ...l, qty: 1 }])} />
            {lines.length > 0 && (
              <ul className="divide-y rounded-md border">
                {lines.map((l, i) => (
                  <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2 text-sm">
                    <Input aria-label="Service name" className="h-9" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
                    <div className="flex shrink-0 items-center gap-1">
                      <Input aria-label="Quantity" type="number" min="0" step="0.25" className="h-9 w-16" value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) })} />
                      <Input aria-label="Price" type="number" min="0" step="0.01" className="h-9 w-24 text-right" value={l.unit_price} onChange={(e) => setLine(i, { unit_price: Number(e.target.value) })} />
                      <button type="button" aria-label={`Remove ${l.description}`} className="grid h-9 w-9 place-items-center rounded-md text-muted-foreground hover:bg-accent" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 text-sm">
                <label className="flex items-center justify-between gap-2">Discount<DiscountInput compact mode={disc.mode} value={disc.value} onChange={(mode, value) => setDisc({ mode, value })} /></label>
                <label className="flex items-center justify-between gap-2">Prepaid / deposit<Input aria-label="Deposit amount" type="number" min="0" step="0.01" className="h-8 w-28 text-right" value={deposit} onChange={(e) => setDeposit(Number(e.target.value))} /></label>
                {deposit > 0 && (
                  <label className="flex items-center justify-between gap-2">Paid by
                    <select aria-label="Deposit method" className="h-8 rounded-md border bg-background px-2 text-sm" value={f.deposit_method} onChange={(e) => setF({ ...f, deposit_method: e.target.value })}>
                      <option value="">—</option><option value="cash">Cash</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="payid">PayID</option>
                    </select>
                  </label>
                )}
              </div>
              <div className="rounded-md bg-muted p-3"><TotalsRows s={summary} taxLabel={`GST (${taxRate}%)`} /></div>
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-xs font-semibold uppercase text-muted-foreground">4 · When & who</legend>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Status</Label>
                <select className={sel} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
                  <option value="quote">Quote</option>
                  <option value="work_order">Work Order</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Assign to</Label>
                <select className={sel} value={f.assigned_to} onChange={(e) => setF({ ...f, assigned_to: e.target.value })}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => (<option key={s.id} value={s.id}>{s.full_name}</option>))}
                </select>
              </div>
              <div className="col-span-2 space-y-1 sm:col-span-1">
                <Label>Start</Label>
                <Input type="datetime-local" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
                <div className="flex flex-wrap gap-1 pt-1">
                  {schedulePresets().map((p) => (
                    <button key={p.label} type="button" className="min-h-8 rounded-full border px-2 text-xs hover:bg-accent" onClick={() => setF({ ...f, start: toLocalInput(p.at) })}>{p.label}</button>
                  ))}
                </div>
              </div>
              <div className="col-span-2 space-y-1 sm:col-span-1">
                <Label>Duration (hours)</Label>
                <Input type="number" min="0.5" step="0.5" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} />
              </div>
            </div>
          </fieldset>

          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-1 text-xs font-semibold uppercase text-muted-foreground">5 · Notes</legend>
            <div className="space-y-1">
              <Label htmlFor="nj-cust">Customer note <span className="font-normal text-muted-foreground">(on quote/invoice)</span></Label>
              <Textarea id="nj-cust" rows={2} value={f.customer_notes} onChange={(e) => setF({ ...f, customer_notes: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="nj-int">Internal note <span className="font-normal text-muted-foreground">(staff only)</span></Label>
              <Textarea id="nj-int" rows={2} value={f.internal_note} onChange={(e) => setF({ ...f, internal_note: e.target.value })} />
            </div>
          </fieldset>
          {(formsQ.data?.length ?? 0) > 0 && (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-semibold uppercase text-muted-foreground">6 · Checklists & safety forms</legend>
              <div className="flex flex-wrap gap-2">
                {formsQ.data!.map((fm) => {
                  const on = (f.form_ids ?? []).includes(fm.id);
                  return <button key={fm.id} type="button" aria-pressed={on} onClick={() => setF({ ...f, form_ids: on ? f.form_ids.filter((x) => x !== fm.id) : [...(f.form_ids ?? []), fm.id] })} className={`min-h-10 rounded-full border px-3 text-sm ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background"}`}>{on ? "✓ " : ""}{fm.name}</button>;
                })}
              </div>
              <p className="text-xs text-muted-foreground">The technician sees these on the job, ready to fill in on site.</p>
            </fieldset>
          )}
          <Button className="w-full" disabled={busy}>{busy ? "Creating…" : `Create job${summary.total > 0 ? ` · ${money(summary.total)}` : ""}`}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { CustomFields, CustomFieldsPrint } from "@/components/CustomFields";
import { createFileRoute, Link, useNavigate } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { useDocumentContext, useQuoteDetail } from "@/components/containers/documentDetail";
import { rows } from "@/lib/repos/rows";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { DocEditor } from "@/components/DocEditor";
import { unwrap, useSettings } from "@/lib/data";
import { workflows } from "@/lib/repos/workflows";
import { invalidateFor, keys } from "@/lib/queryKeys";
import { canTransition } from "@mrtrady/domain/stateMachines";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShareLink } from "@/components/Kit";
import { Switch } from "@/components/ui/switch";
import { SendButton } from "@/components/SendDocument";
import { QuoteThread } from "@/components/QuoteThread";
import { quoteThreadRepo } from "@/lib/repos/quoteThread";
import { calcTotals, depositAmount, money, quoteActiveLines, quoteOptions } from "@mrtrady/domain/money";

export const Route = createFileRoute("/_authenticated/quotes/$id")({
  head: () => ({ meta: [{ title: "Quote — Mr Trady" }] }),
  component: QuotePage,
});

function QuotePage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: settings } = useSettings();
  const { quote: q, refresh, patch } = useQuoteDetail(id);
  const docCtx = useDocumentContext({ jobId: q?.job_id, divisionId: q?.division_id });
  if (!q) return <div className="p-6 text-muted-foreground">Loading…</div>;
  const setStatus = async (status: "draft" | "sent" | "accepted" | "declined") => {
    if (q && !canTransition("quote", q.status, status)) { toast.error(`A ${q.status} quote can't be marked ${status}`); return; }
    const { error } = await rows("quotes").update(id, { status });
    if (error) toast.error(error.message);
    refresh();
  };

  async function accept() {
    try {
      const jobId = await workflows.acceptQuote(id);
      invalidateFor(qc, "quote", { id, jobId, clientId: q!.client_id });
      toast.success("Quote accepted — job is ready to schedule");
      navigate({ to: "/jobs/$id", params: { id: jobId } });
    } catch (e) { toast.error((e as Error).message); }
  }

  async function toInvoice() {
    try {
      const invoiceId = await workflows.invoiceFromQuote(id, settings?.payment_terms_days);
      invalidateFor(qc, "invoice", { id: invoiceId, quoteId: id });
      navigate({ to: "/invoices/$id", params: { id: invoiceId } });
    } catch (e) { toast.error((e as Error).message); }
  }

  const lines = [...q.quote_lines].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
  const opts = quoteOptions(lines);
  const activeTotal = calcTotals(quoteActiveLines(lines, q.chosen_option), q.tax_rate, q.discount).total;

  async function revise() {
    try { const v = await quoteThreadRepo.revise(id); toast.success(`Now editing version ${v} — make changes, then Send again`); refresh(); }
    catch (e) { toast.error(e); }
  }

  async function duplicate() {
    try {
      const id = await workflows.duplicateQuote(q!.id);
      toast.success("Quote and all pricing options duplicated");
      navigate({ to: "/quotes/$id", params: { id } });
    } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <>
      <PageHeader
        title={`${settings?.quote_prefix ?? ""}${q.quote_no}`}
        subtitle={q.clients?.name}
        actions={
          <>
            <StatusPill status={q.status} />
            <SendButton target={{ kind: "quote", id: q.id, path: `/q/${q.share_token}`, number: `${settings?.quote_prefix ?? ""}${q.quote_no}`, total: money(activeTotal), client: q.clients, businessName: docCtx.business?.name }} onSent={refresh} />
            <ShareLink path={`/q/${q.share_token}`} label="Client link" />
            {q.status !== "accepted" && (q.status === "sent" || q.status === "declined") && <Button variant="outline" onClick={revise}>Revise & resend</Button>}
            {q.status === "draft" && <Button variant="outline" onClick={() => setStatus("sent")}>Mark sent</Button>}
            {q.status !== "accepted" && <Button variant="outline" onClick={() => setStatus("declined")}>Declined</Button>}
            {q.status !== "accepted" && <Button onClick={accept}>Accept → job</Button>}
            <Button variant="secondary" onClick={toInvoice}>Convert to invoice</Button>
            <Button variant="ghost" onClick={duplicate}>Duplicate</Button>
            {q.job_id && <Button variant="ghost" asChild><Link to="/jobs/$id" params={{ id: q.job_id }}>View job</Link></Button>}
          </>
        }
      />
      {q.responded_at && q.status !== "draft" && (
        <div className="no-print mx-auto mt-6 max-w-4xl px-6">
          <div className="flex items-center gap-4 rounded-lg border bg-card p-4 text-sm">
            <div>{q.status === "accepted" ? "Accepted" : "Declined"} online by <b>{q.accepted_name}</b> on {format(new Date(q.responded_at), "d MMM yyyy h:mm a")}{q.decline_reason ? ` — "${q.decline_reason}"` : ""}</div>
            {q.accepted_signature && <img src={q.accepted_signature} alt="Client signature" className="h-12 rounded border bg-background" />}
          </div>
        </div>
      )}
      <div className="no-print mx-auto flex max-w-4xl flex-col gap-3 px-4 pt-6 sm:flex-row sm:px-6">
        <Input defaultValue={q.title} onBlur={async (e) => { await patch({ title: e.target.value }); }} />
        <Input type="date" className="sm:w-44" defaultValue={q.valid_until ?? ""} onBlur={async (e) => { await patch({ valid_until: e.target.value || null }); }} />
      </div>
      <div className="no-print mx-auto max-w-4xl px-4 pt-4 sm:px-6">
        <details className="rounded-lg border bg-card p-4" open={opts.length > 0 || lines.some((l) => l.optional)}>
          <summary className="cursor-pointer font-semibold">Options, add-ons & deposit</summary>
          <p className="mt-2 text-sm text-muted-foreground">Give lines an option name (e.g. Good / Better / Best) so the client picks one. Lines without an option are always included. Tick "Optional" for add-ons the client can choose.</p>
          <ul className="mt-3 space-y-2 md:hidden">
            {lines.map((l) => (
              <li key={l.id} className="space-y-2 rounded-md border p-3">
                <div className="flex items-start justify-between gap-2 text-sm"><span className="min-w-0 break-words font-medium">{l.description}</span><span className="shrink-0 tabular-nums">{money(Number(l.qty) * Number(l.unit_price))}</span></div>
                <Input aria-label="Option name" disabled={q.status === "accepted"} placeholder="Option (blank = always included)" defaultValue={l.option_name ?? ""} onBlur={async (e) => { await rows("quote_lines").update(l.id, { option_name: e.target.value.trim() || null }); refresh(); }} />
                <label className="flex h-11 items-center justify-between rounded-md bg-muted/50 px-3 text-sm">Optional add-on<Switch disabled={q.status === "accepted"} checked={l.optional} onCheckedChange={async (v) => { await rows("quote_lines").update(l.id, { optional: v, selected: !v }); refresh(); }} /></label>
              </li>
            ))}
          </ul>
          <table className="mt-3 hidden w-full text-sm md:table">
            <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th>Line</th><th>Option</th><th>Optional add-on</th></tr></thead>
            <tbody className="divide-y">
              {lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-1">{l.description} — {money(Number(l.qty) * Number(l.unit_price))}</td>
                  <td className="w-40 py-1"><Input disabled={q.status === "accepted"} placeholder="Always included" defaultValue={l.option_name ?? ""} onBlur={async (e) => { await rows("quote_lines").update(l.id, { option_name: e.target.value.trim() || null }); refresh(); }} /></td>
                  <td className="w-32 py-1 text-center"><input type="checkbox" aria-label="Optional" disabled={q.status === "accepted"} checked={l.optional} onChange={async (e) => { await rows("quote_lines").update(l.id, { optional: e.target.checked, selected: !e.target.checked }); refresh(); }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
            {opts.map((o) => <span key={o}>{o}: <b>{money(calcTotals(quoteActiveLines(lines.map((l) => ({ ...l, selected: false })), o), q.tax_rate).total)}</b></span>)}
            {q.chosen_option && <span>Client chose <b>{q.chosen_option}</b></span>}
            <label className="flex items-center gap-2">Deposit % <Input type="number" min={0} max={100} className="w-20" defaultValue={q.deposit_pct} onBlur={async (e) => { await patch({ deposit_pct: Number(e.target.value) || 0 }); }} /></label>
            {Number(q.deposit_pct) > 0 && <span>Deposit {money(depositAmount(activeTotal, q.deposit_pct))} · paid {money(q.deposit_paid)}</span>}
          </div>
        </details>
      </div>
      <details className="no-print mx-6 mt-4 rounded-lg border bg-card p-4"><summary className="cursor-pointer text-sm font-semibold">Extra fields</summary><div className="mt-3"><CustomFields entity="quote" id={q.id} values={q.custom_values as Record<string, unknown>} /></div></details>
      <DocEditor
        kind="quote"
        number={`${settings?.quote_prefix ?? ""}${q.quote_no}`}
        client={q.clients}
        issueDate={q.issue_date}
        dueLabel="Valid until"
        dueDate={q.valid_until}
        taxRate={Number(q.tax_rate)}
        notes={q.notes}
        lines={lines}
        discount={Number(q.discount ?? 0)}
        onDiscount={q.status !== "accepted" ? async (v) => { await patch({ discount: v }); } : undefined}
        editable={q.status !== "accepted"}
        onSaveLines={async (next) => { await workflows.replaceLines("quote", id, next); refresh(); }}
        business={docCtx.business}
        job={docCtx.job}
        site={docCtx.site}
        docNo={q.quote_no}
        divisionId={q.division_id}
        onDivision={async (d) => { await patch({ division_id: d }); }}
      />
      <div className="mx-auto max-w-4xl px-4 pb-4 sm:px-6"><QuoteThread quoteId={q.id} /></div>
      <div className="mx-auto max-w-4xl px-6 pb-6"><CustomFieldsPrint entity="quote" values={q.custom_values as Record<string, unknown>} /></div>
    </>
  );
}

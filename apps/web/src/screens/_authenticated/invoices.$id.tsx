import { keys } from "@/lib/queryKeys";
import { workflows } from "@/lib/repos/workflows";
import { CustomFields, CustomFieldsPrint } from "@/components/CustomFields";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { documentDetailRepo } from "@/lib/repos/settingsAdmin";
import { useDocumentContext, useInvoiceDetail } from "@/components/containers/documentDetail";
import { rows } from "@/lib/repos/rows";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { DocEditor } from "@/components/DocEditor";
import { logActivity, unwrap, useSettings } from "@/lib/data";
import { toast } from "@/lib/toast";
import { canTransition } from "@mrtrady/domain/stateMachines";
import { Button } from "@/components/ui/button";
import { InvoicePayments } from "@/components/InvoicePayments";
import { TerminalPay } from "@/components/TerminalPay";
import { TapToPay } from "@/components/TapToPay";
import { invoiceBalance as termBal } from "@mrtrady/domain/accounting";
import { ShareLink } from "@/components/Kit";
import { SendButton } from "@/components/SendDocument";
import { money } from "@mrtrady/domain/money";

export const Route = createFileRoute("/_authenticated/invoices/$id")({
  head: () => ({ meta: [{ title: "Invoice — Mr Trady" }] }),
  component: InvoicePage,
});

function InvoicePage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { data: settings } = useSettings();
  const { invoice: inv, refresh, patch } = useInvoiceDetail(id);
  const docCtx = useDocumentContext({ jobId: inv?.job_id, divisionId: inv?.division_id });
  if (!inv) return <div className="p-6 text-muted-foreground">Loading…</div>;
  const num = `${settings?.invoice_prefix ?? ""}${inv.invoice_no}`;

  async function setStatus(status: "draft" | "sent" | "paid" | "void") {
    if (!canTransition("invoice", inv!.status, status)) { toast.error(`A ${inv!.status} invoice can't be marked ${status}`); return; }
    const { error } = await rows("invoices").update(id, { status, paid_at: status === "paid" ? new Date().toISOString() : null });
    if (error) { toast.error(error.message); return; }
    if (inv!.job_id) {
      if (status === "paid") await documentDetailRepo.markJobPaid(inv!.job_id);
      await logActivity(inv!.job_id, `Invoice ${num} marked ${status}`);
    }
    refresh();
  }

  const bal = termBal(inv.invoice_lines, inv.tax_rate, inv.payments, inv.credit_notes, inv.discount ?? 0);
  const lines = [...inv.invoice_lines].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));

  return (
    <>
      <PageHeader
        title={num}
        subtitle={inv.clients?.name}
        actions={
          <>
            <StatusPill status={inv.status} />
            {inv.clients?.portal_token && <SendButton target={{ kind: "invoice", id: inv.id, path: `/portal/${inv.clients.portal_token}`, number: num, total: money(termBal(inv.invoice_lines, inv.tax_rate, inv.payments, inv.credit_notes, inv.discount ?? 0).total), due: inv.due_date, client: inv.clients, businessName: docCtx.business?.name }} onSent={refresh} />}
            {inv.clients?.portal_token && inv.status !== "paid" && inv.status !== "void" && <SendButton variant="outline" label="Send payment link" target={{ kind: "payment", id: inv.id, path: `/portal/${inv.clients.portal_token}`, number: num, total: money(termBal(inv.invoice_lines, inv.tax_rate, inv.payments, inv.credit_notes, inv.discount ?? 0).balance), client: inv.clients, businessName: docCtx.business?.name }} />}
            {inv.clients?.portal_token && <ShareLink path={`/portal/${inv.clients.portal_token}`} label="Client portal link" />}
            {inv.status === "draft" && <Button variant="outline" onClick={() => setStatus("sent")}>Mark sent</Button>}
            {inv.status !== "paid" && inv.status !== "void" && <TerminalPay invoiceId={inv.id} balance={termBal(inv.invoice_lines, inv.tax_rate, inv.payments, inv.credit_notes, inv.discount ?? 0).balance} onPaid={refresh} />}
            {inv.status !== "paid" && inv.status !== "void" && <TapToPay invoiceId={inv.id} balance={termBal(inv.invoice_lines, inv.tax_rate, inv.payments, inv.credit_notes, inv.discount ?? 0).balance} onPaid={refresh} />}
            {inv.status !== "paid" && <Button onClick={() => setStatus("paid")}>Mark paid</Button>}
            {inv.status !== "void" && inv.status !== "paid" && <Button variant="ghost" onClick={() => setStatus("void")}>Void</Button>}
            {inv.job_id && <Button variant="ghost" asChild><Link to="/jobs/$id" params={{ id: inv.job_id }}>View job</Link></Button>}
          </>
        }
      />
      <div className="no-print pt-6"><InvoicePayments invoice={inv} onChange={refresh} onPaidInFull={() => setStatus("paid")} /></div>
      <details className="no-print mx-6 mt-4 rounded-lg border bg-card p-4"><summary className="cursor-pointer text-sm font-semibold">Extra fields</summary><div className="mt-3"><CustomFields entity="invoice" id={inv.id} values={inv.custom_values as Record<string, unknown>} /></div></details>
      <DocEditor
        kind="invoice"
        number={num}
        client={inv.clients}
        issueDate={inv.issue_date}
        dueLabel="Due"
        dueDate={inv.due_date}
        taxRate={Number(inv.tax_rate)}
        notes={inv.notes}
        lines={lines}
        editable={inv.status === "draft" || inv.status === "sent"}
        onSaveLines={async (next) => { await workflows.replaceLines("invoice", id, next); refresh(); }}
        business={docCtx.business}
        job={docCtx.job}
        site={docCtx.site}
        docNo={inv.invoice_no}
        paid={bal.paid + bal.credited}
        cardLink={inv.clients?.portal_token && typeof window !== "undefined" ? `${window.location.origin}/portal/${inv.clients.portal_token}` : null}
        divisionId={inv.division_id}
        onDivision={async (d) => { await patch({ division_id: d }); }}
        discount={Number(inv.discount)}
        onDiscount={async (v) => { await patch({ discount: v }); }}
      />
      <div className="mx-auto max-w-4xl px-6 pb-6"><CustomFieldsPrint entity="invoice" values={inv.custom_values as Record<string, unknown>} /></div>
    </>
  );
}

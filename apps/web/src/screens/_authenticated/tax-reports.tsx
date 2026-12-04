import { accountRepo } from "@/lib/repos/account";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { unwrap, useSettings, allRows } from "@/lib/data";
import { useMe } from "@/lib/auth";
import { money } from "@mrtrady/domain/money";
import { downloadCsv } from "@mrtrady/domain/accounting";
import { basQuarters, basSummary, financialYear, tparRows, xeroInvoiceRows } from "@/lib/tax";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/tax-reports")({
  head: () => ({ meta: [{ title: "Tax reports & accounting sync — Mr Trady" }] }),
  component: TaxReports,
});

const PROVIDERS = [
  { id: "xero", name: "Xero" },
  { id: "myob", name: "MYOB" },
  { id: "quickbooks", name: "QuickBooks" },
] as const;

function TaxReports() {
  const { data: me } = useMe();
  const { data: s } = useSettings();
  const qc = useQueryClient();
  const [fy, setFy] = useState(financialYear(new Date()));
  const { data } = useQuery({
    queryKey: [keys.taxData],
    queryFn: async () => {
      const [inv, bills, exp] = await Promise.all([
        allRows((a, b) => accountRepo.invoicesForTax(a, b)),
        allRows((a, b) => accountRepo.billsForTax(a, b)),
        allRows((a, b) => accountRepo.expensesForTax(a, b)),
      ]);
      return { inv: unwrap(inv), bills: unwrap(bills), exp: unwrap(exp) };
    },
  });
  const { data: conns = [] } = useQuery({ queryKey: [keys.integrations], queryFn: async () => (await accountRepo.allConnections()).data ?? [] });
  if (!data) return null;
  const costs = [
    ...data.bills.map((b) => ({ date: b.issue_date, amount: b.amount, tax: b.tax })),
    ...data.exp.map((e) => ({ date: e.spent_on, amount: e.amount, tax: e.tax })),
  ];
  const quarters = basQuarters(fy).map((q) => ({ ...q, ...basSummary(data.inv, costs, q.from, q.to) }));
  const tpar = tparRows(data.bills.map((b) => ({ paid_at: b.paid_at, amount: b.amount, tax: b.tax, supplier: b.suppliers })), fy);

  async function request(provider: string) {
    const { error } = await accountRepo.requestConnection(provider);
    if (error) toast.error(error.message); else toast.success("Saved — sync switches on once the connection is approved. Use the CSV export meanwhile.");
    qc.invalidateQueries({ queryKey: [keys.integrations] });
  }

  return (
    <>
      <PageHeader title="Tax reports & accounting sync" subtitle="BAS, TPAR and exports for your accountant. In-house accounting stays your main record." actions={
        <select aria-label="Financial year" className="h-9 rounded-md border bg-background px-2 text-sm" value={fy} onChange={(e) => setFy(+e.target.value)}>
          {[0, 1, 2].map((i) => { const y = financialYear(new Date()) - i; return <option key={y} value={y}>FY {y - 1}–{String(y).slice(2)}</option>; })}
        </select>} />
      <div className="space-y-6 p-6">
        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-semibold">BAS / GST summary</h3>
          <p className="text-sm text-muted-foreground">Accrual basis. Check with your accountant before lodging.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="stack-table w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="py-2">Quarter</th><th>G1 Total sales</th><th>1A GST on sales</th><th>1B GST on purchases</th><th>Net GST payable</th></tr></thead>
              <tbody className="divide-y">{quarters.map((q) => <tr key={q.label}><td className="py-2">{q.label}</td><td>{money(q.g1)}</td><td>{money(q.gst1A)}</td><td>{money(q.gst1B)}</td><td className="font-semibold">{money(q.netGst)}</td></tr>)}</tbody>
            </table>
          </div>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => downloadCsv(`bas-fy${fy}.csv`, quarters.map(({ label, g1, gst1A, gst1B, netGst }) => ({ quarter: label, G1: g1, "1A": gst1A, "1B": gst1B, net: netGst })))}>Download BAS CSV</Button>
        </section>

        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Taxable payments annual report (TPAR)</h3>
          <p className="text-sm text-muted-foreground">Paid supplier bills this financial year, grouped by contractor. Add ABNs on your suppliers. Due 28 August.</p>
          <table className="stack-table mt-3 w-full text-sm">
            <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="py-2">Contractor</th><th>ABN</th><th>Total paid (incl GST)</th><th>GST</th></tr></thead>
            <tbody className="divide-y">{tpar.map((r) => <tr key={r.abn + r.name}><td className="py-2">{r.name}</td><td>{r.abn || <span className="text-destructive">missing</span>}</td><td>{money(r.gross)}</td><td>{money(r.gst)}</td></tr>)}
              {tpar.length === 0 && <tr><td colSpan={4} className="py-3 text-muted-foreground">No paid supplier bills in this year.</td></tr>}</tbody>
          </table>
          <Button variant="outline" size="sm" className="mt-3" disabled={!tpar.length} onClick={() => downloadCsv(`tpar-fy${fy}.csv`, tpar)}>Download TPAR CSV</Button>
        </section>

        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Accounting software</h3>
          <p className="text-sm text-muted-foreground">Optional. Export invoices in Xero's import format (MYOB and QuickBooks accept it with column matching), or ask to switch on live sync.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => downloadCsv("invoices-xero.csv", xeroInvoiceRows(data.inv.filter((i) => i.status !== "draft" && i.status !== "void").map((i) => ({ ...i, client: i.clients })), s?.invoice_prefix ?? "INV-"))}>Export invoices (Xero format)</Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {PROVIDERS.map((p) => {
              const c = conns.find((x) => x.provider === p.id);
              return (
                <div key={p.id} className="rounded-md border p-3">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{c ? (c.status === "connected" ? `Connected${c.last_sync_at ? ` · synced ${new Date(c.last_sync_at).toLocaleDateString()}` : ""}` : "Requested — waiting for approval") : "Not connected"}</div>
                  {!c && me?.isAdmin && <Button size="sm" variant="outline" className="mt-2" onClick={() => request(p.id)}>Request live sync</Button>}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}

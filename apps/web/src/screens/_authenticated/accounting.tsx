import { financeRepo } from "@/lib/repos/finance";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { endOfMonth, format, startOfMonth, startOfQuarter, endOfQuarter, startOfYear } from "date-fns";
import { toast } from "@/lib/toast";
import { Download } from "lucide-react";
import { save } from "@/lib/save";
import { PageHeader } from "@/components/AppShell";
import { unwrap, useSettings, allRows } from "@/lib/data";
import { calcTotals, money } from "@mrtrady/domain/money";
import { agingBucket, downloadCsv, invoiceBalance, profitAndLoss, type AgingBucket } from "@mrtrady/domain/accounting";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, KV, Del, Table, QuickAdd } from "@/components/Kit";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/accounting")({
  head: () => ({ meta: [{ title: "Accounting — Mr Trady" }] }),
  component: Accounting,
});

const PERIODS = {
  month: () => [startOfMonth(new Date()), endOfMonth(new Date())],
  quarter: () => [startOfQuarter(new Date()), endOfQuarter(new Date())],
  year: () => [startOfYear(new Date()), new Date()],
} as const;
const d = (x: Date) => format(x, "yyyy-MM-dd");

function useAccounts() {
  return useQuery({
    queryKey: [keys.accounting],
    queryFn: async () => {
      const [inv, pay, cn, bills, exp, sup] = await Promise.all([
        allRows((a, b) => financeRepo.arInvoices(a, b)),
        allRows((a, b) => financeRepo.payments(a, b)),
        allRows((a, b) => financeRepo.creditNotes(a, b)),
        allRows((a, b) => financeRepo.bills(a, b)),
        allRows((a, b) => financeRepo.expenses(a, b)),
        financeRepo.suppliers(),
      ]);
      return { invoices: unwrap(inv), payments: unwrap(pay), credits: unwrap(cn), bills: unwrap(bills), expenses: unwrap(exp), suppliers: unwrap(sup) };
    },
  });
}

function Accounting() {
  const { data } = useAccounts();
  const { data: settings } = useSettings();
  const qc = useQueryClient();
  const [period, setPeriod] = useState<keyof typeof PERIODS>("quarter");
  if (!data) return <div className="p-6 text-muted-foreground">Loading…</div>;
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.accounting] });
  const [from, to] = PERIODS[period]().map(d) as [string, string];
  const inP = (x: string) => x >= from && x <= to;

  const sales = data.invoices.filter((i) => i.status !== "draft" && inP(i.issue_date)).map((i) => calcTotals(i.invoice_lines, i.tax_rate, i.discount));
  const salesEx = sales.reduce((s, t) => s + t.subtotal, 0);
  const gstCollected = sales.reduce((s, t) => s + t.tax, 0);
  const billsP = data.bills.filter((b) => inP(b.issue_date));
  const expP = data.expenses.filter((e) => inP(e.spent_on));
  const costsEx = billsP.reduce((s, b) => s + Number(b.amount), 0) + expP.reduce((s, e) => s + Number(e.amount), 0);
  const gstPaid = billsP.reduce((s, b) => s + Number(b.tax), 0) + expP.reduce((s, e) => s + Number(e.tax), 0);
  const pl = profitAndLoss(salesEx, costsEx);

  const today = new Date();
  const aging: Record<AgingBucket, number> = { current: 0, "1-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  const owing = data.invoices.filter((i) => i.status === "sent").map((i) => ({ i, bal: invoiceBalance(i.invoice_lines, i.tax_rate, i.payments, i.credit_notes, i.discount).balance })).filter((x) => x.bal > 0);
  owing.forEach(({ i, bal }) => { aging[agingBucket(i.due_date ? new Date(i.due_date) : null, today)] += bal; });

  async function add(table: "bills" | "expenses" | "suppliers", row: Record<string, unknown>) {
    const { error } = await financeRepo.insertLedger(table, row);
    if (error) toast.error(error.message); else refresh();
  }
  async function del(table: "bills" | "expenses" | "suppliers" | "payments" | "credit_notes", id: string) {
    if (await save(financeRepo.deleteLedger(table, id), "Deleted")) refresh();
  }

  return (
    <>
      <PageHeader title="Accounting" subtitle="Payments, bills, expenses, GST and profit — all in Mr Trady." actions={
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={period} onChange={(e) => setPeriod(e.target.value as keyof typeof PERIODS)}>
          <option value="month">This month</option><option value="quarter">This quarter</option><option value="year">This year</option>
        </select>} />
      <div className="p-6">
        <Tabs defaultValue="overview">
          <TabsList className="flex-wrap">
            {["overview", "receivables", "payments", "bills", "expenses", "suppliers"].map((t) => <TabsTrigger key={t} value={t} className="capitalize">{t}</TabsTrigger>)}
          </TabsList>

          <TabsContent value="overview" className="mt-4 grid gap-4 md:grid-cols-2">
            <Card title={`Profit & loss (${from} to ${to})`}>
              <KV k="Sales (ex tax)" v={money(pl.income)} /><KV k="Costs (ex tax)" v={money(pl.costs)} /><KV k="Net profit" v={money(pl.profit)} strong />
            </Card>
            <Card title="GST summary">
              <KV k="GST collected on sales" v={money(gstCollected)} /><KV k="GST paid on purchases" v={money(gstPaid)} /><KV k="GST payable" v={money(gstCollected - gstPaid)} strong />
            </Card>
            <div className="md:col-span-2">
              <Button variant="outline" onClick={() => downloadCsv("ledger", [
                ...data.invoices.filter((i) => i.status !== "draft" && inP(i.issue_date)).map((i) => { const t = calcTotals(i.invoice_lines, i.tax_rate, i.discount); return { date: i.issue_date, type: "Sale", ref: `${settings?.invoice_prefix}${i.invoice_no}`, party: i.clients?.name, net: t.subtotal, tax: t.tax, gross: t.total }; }),
                ...billsP.map((b) => ({ date: b.issue_date, type: "Bill", ref: b.bill_no, party: b.suppliers?.name, net: -b.amount, tax: -b.tax, gross: -(Number(b.amount) + Number(b.tax)) })),
                ...expP.map((e) => ({ date: e.spent_on, type: "Expense", ref: e.category, party: e.description, net: -e.amount, tax: -e.tax, gross: -(Number(e.amount) + Number(e.tax)) })),
                ...data.payments.filter((p) => inP(p.paid_at)).map((p) => ({ date: p.paid_at, type: `Payment (${p.method})`, ref: `${settings?.invoice_prefix}${p.invoices?.invoice_no}`, party: p.invoices?.clients?.name, net: "", tax: "", gross: p.amount })),
              ])}><Download /> Export ledger for accountant (CSV)</Button>
            </div>
          </TabsContent>

          <TabsContent value="receivables" className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(Object.keys(aging) as AgingBucket[]).map((b) => <div key={b} className="rounded-lg border bg-card p-3"><div className="text-xs uppercase text-muted-foreground">{b === "current" ? "Not due" : `${b} days`}</div><div className="font-display text-lg font-bold">{money(aging[b])}</div></div>)}
            </div>
            <Table head={["Invoice", "Client", "Due", "Owing"]} rows={owing.map(({ i, bal }) => [`${settings?.invoice_prefix}${i.invoice_no}`, i.clients?.name, i.due_date ?? "—", money(bal)])} />
          </TabsContent>

          <TabsContent value="payments" className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">Record payments and credit notes from each invoice page.</p>
            <Table head={["Date", "Invoice", "Client", "Method", "Amount", ""]} rows={data.payments.map((p) => [p.paid_at, `${settings?.invoice_prefix}${p.invoices?.invoice_no}`, p.invoices?.clients?.name, p.method, money(p.amount), <Del key="d" onClick={() => del("payments", p.id)} />])} />
            <h3 className="font-semibold">Credit notes</h3>
            <Table head={["Date", "Invoice", "Reason", "Amount", ""]} rows={data.credits.map((c) => [c.issued_at, `${settings?.invoice_prefix}${c.invoices?.invoice_no}`, c.reason, money(c.amount), <Del key="d" onClick={() => del("credit_notes", c.id)} />])} />
          </TabsContent>

          <TabsContent value="bills" className="mt-4 space-y-4">
            <QuickAdd fields={[["supplier_id", "Supplier", data.suppliers.map((s) => [s.id, s.name] as [string, string])], ["bill_no", "Bill #"], ["issue_date", "Date", "date"], ["due_date", "Due", "date"], ["amount", "Amount ex tax", "number"], ["tax", "Tax", "number"]]} onAdd={(r) => add("bills", r)} />
            <Table head={["Date", "Supplier", "Bill #", "Ex tax", "Tax", "Status", ""]} rows={data.bills.map((b) => [b.issue_date, b.suppliers?.name, b.bill_no, money(b.amount), money(b.tax),
              b.paid_at ? `Paid ${b.paid_at}` : <Button key="p" size="sm" variant="outline" onClick={async () => { if (await save(financeRepo.markBillPaid(b.id, d(new Date())), "Marked paid")) refresh(); }}>Mark paid</Button>,
              <Del key="d" onClick={() => del("bills", b.id)} />])} />
          </TabsContent>

          <TabsContent value="expenses" className="mt-4 space-y-4">
            <QuickAdd fields={[["description", "Description"], ["category", "Category", [["materials", "Materials"], ["fuel", "Fuel"], ["tools", "Tools"], ["subcontractor", "Subcontractor"], ["other", "Other"]]], ["spent_on", "Date", "date"], ["amount", "Amount ex tax", "number"], ["tax", "Tax", "number"]]} onAdd={(r) => add("expenses", r)} />
            <Table head={["Date", "Description", "Category", "Job", "Ex tax", "Tax", ""]} rows={data.expenses.map((e) => [e.spent_on, e.description, e.category, e.jobs ? `#${e.jobs.job_no}` : "—", money(e.amount), money(e.tax), <Del key="d" onClick={() => del("expenses", e.id)} />])} />
          </TabsContent>

          <TabsContent value="suppliers" className="mt-4 space-y-4">
            <QuickAdd fields={[["name", "Name"], ["email", "Email"], ["phone", "Phone"]]} onAdd={(r) => add("suppliers", r)} />
            <Table head={["Name", "Email", "Phone", ""]} rows={data.suppliers.map((s) => [s.name, s.email, s.phone, <Del key="d" onClick={() => del("suppliers", s.id)} />])} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}


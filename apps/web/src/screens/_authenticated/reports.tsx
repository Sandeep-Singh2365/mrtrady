import { financeRepo } from "@/lib/repos/finance";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download, Star } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { Card, Table } from "@/components/Kit";
import { unwrap, useSettings } from "@/lib/data";
import { money } from "@mrtrady/domain/money";
import { downloadCsv, jobProfit } from "@mrtrady/domain/accounting";
import { monthsBetween, rangeFor, type RangeKey } from "@/lib/reportRanges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Reports — Mr Trady" }] }),
  component: Reports,
});

type Named = { name: string; revenue: number };
type Summary = {
  total: number; invoices: number; months: { month: string; revenue: number }[];
  by_client: Named[]; by_staff: Named[]; by_source: Named[];
  quotes: { accepted: number; declined: number; sent: number };
  feedback: { count: number; avg: number | null }; recent_feedback: { rating: number; comment: string | null; job_no: number | null }[];
  staff: { staff: string; jobs: number; completed: number; hours: number; rating: number | null }[];
  profit: { job: string; revenue: number; costs: number; hours: number }[];
};

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "this_month", label: "This month" }, { key: "last_month", label: "Last month" }, { key: "quarter", label: "This quarter" },
  { key: "fy", label: "Financial year" }, { key: "last_12", label: "Last 12 months" }, { key: "custom", label: "Custom" },
];

function Empty({ text }: { text: string }) {
  return <div className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">{text} <Link to="/invoices" className="font-medium text-primary underline">Go to invoices</Link></div>;
}

function Reports() {
  const { data: settings } = useSettings();
  const [range, setRange] = useState<RangeKey>("last_12");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const country = (settings as { country?: string } | undefined)?.country === "NZ" ? "NZ" : "AU";
  const r = rangeFor(range, new Date(), country, custom.from && custom.to ? custom : undefined);
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [keys.reports, r.from, r.to],
    queryFn: async () => unwrap(await financeRepo.summary(r.from, r.to)) as unknown as Summary,
  });

  const months = monthsBetween(r.from, r.to);
  const byMonth = Object.fromEntries((data?.months ?? []).map((m) => [m.month, Number(m.revenue)]));
  const max = Math.max(1, ...months.map((m) => byMonth[m] ?? 0));
  const decided = (data?.quotes.accepted ?? 0) + (data?.quotes.declined ?? 0);
  const winRate = decided ? Math.round(((data?.quotes.accepted ?? 0) / decided) * 100) : 0;
  const prof = (data?.profit ?? []).map((p) => { const { profit, margin } = jobProfit(Number(p.revenue), Number(p.costs)); return { ...p, profit, margin, per_hour: p.hours ? Math.round(profit / Number(p.hours)) : 0 }; });
  const noRevenue = !data || data.invoices === 0;

  return (
    <>
      <PageHeader title="Reports" subtitle="Revenue figures exclude tax and count sent and paid invoices." />
      <div className="no-print flex flex-wrap items-center gap-2 border-b bg-card px-4 py-3 sm:px-6" role="group" aria-label="Date range">
        {RANGES.map((x) => <Button key={x.key} size="sm" variant={range === x.key ? "default" : "outline"} aria-pressed={range === x.key} onClick={() => setRange(x.key)}>{x.label}</Button>)}
        {range === "custom" && <span className="flex items-center gap-2"><Input type="date" aria-label="From" className="h-9 w-40" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />to<Input type="date" aria-label="To" className="h-9 w-40" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></span>}
        <span className="text-xs text-muted-foreground sm:ml-auto">{r.from} → {r.to}</span>
      </div>
      {error ? (
        <div className="m-6 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">Reports couldn't load: {(error as Error).message} <Button size="sm" variant="outline" className="ml-2" onClick={() => refetch()}>Try again</Button></div>
      ) : isLoading || !data ? <div className="p-6 text-muted-foreground">Loading reports…</div> : (
      <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-2">
        <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-4">
          {[["Revenue (ex tax)", money(data.total)], ["Invoices", String(data.invoices)], ["Quote win rate", `${winRate}%`], ["Customer rating", data.feedback.avg ? `${data.feedback.avg} ★` : "—"]].map(([k, v]) => (
            <div key={k} className="rounded-lg border bg-card p-4"><div className="text-xs uppercase text-muted-foreground">{k}</div><div className="font-display text-2xl font-bold tabular-nums">{v}</div></div>
          ))}
        </div>
        <Card title="Revenue by month">
          {noRevenue ? <Empty text="No sent or paid invoices in this period yet." /> : (
            <div className="flex h-44 items-stretch gap-1" role="img" aria-label="Revenue by month chart">
              {months.map((m) => (
                <div key={m} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(2, ((byMonth[m] ?? 0) / max) * 100)}%`, opacity: byMonth[m] ? 1 : 0.15 }} title={`${m}: ${money(byMonth[m] ?? 0)}`} />
                  <span className="text-[10px] text-muted-foreground">{m.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
          <Button size="sm" variant="outline" onClick={() => downloadCsv("revenue-by-month", months.map((m) => ({ month: m, revenue: byMonth[m] ?? 0 })))}><Download /> CSV</Button>
        </Card>
        <Card title="Quotes & feedback">
          <div className="grid grid-cols-2 gap-3">
            <div><div className="text-xs uppercase text-muted-foreground">Quote win rate</div><div className="font-display text-3xl font-bold">{winRate}%</div><div className="text-xs text-muted-foreground">{data.quotes.accepted} won · {data.quotes.declined} lost · {data.quotes.sent} waiting</div></div>
            <div><div className="text-xs uppercase text-muted-foreground">Customer rating</div><div className="flex items-center gap-1 font-display text-3xl font-bold">{data.feedback.avg ?? "—"}<Star className="h-6 w-6 fill-primary text-primary" /></div><div className="text-xs text-muted-foreground">{data.feedback.count} reviews</div></div>
          </div>
          <ul className="space-y-1 text-sm">{data.recent_feedback.map((f, i) => <li key={i} className="text-muted-foreground">{"★".repeat(f.rating)} #{f.job_no} {f.comment}</li>)}</ul>
        </Card>
        <Card title="Revenue by client">{data.by_client.length ? <Table head={["Client", "Revenue"]} rows={data.by_client.map((x) => [x.name, money(x.revenue)])} /> : <Empty text="No client revenue in this period." />}<Button size="sm" variant="outline" onClick={() => downloadCsv("revenue-by-client", data.by_client)}><Download /> CSV</Button></Card>
        <Card title="Revenue by staff">{data.by_staff.length ? <Table head={["Staff", "Revenue"]} rows={data.by_staff.map((x) => [x.name, money(x.revenue)])} /> : <Empty text="Invoice jobs with staff assigned to see this." />}<Button size="sm" variant="outline" onClick={() => downloadCsv("revenue-by-staff", data.by_staff)}><Download /> CSV</Button></Card>
        <Card title="Revenue by lead source">{data.by_source.length ? <Table head={["Source", "Revenue"]} rows={data.by_source.map((x) => [x.name, money(x.revenue)])} /> : <Empty text="No revenue in this period." />}</Card>
        <Card title="Staff performance">
          {data.staff.length ? <Table head={["Staff", "Jobs", "Completed", "Hours (timesheets)", "Avg rating"]} rows={data.staff.map((p) => [p.staff, p.jobs, p.completed, Number(p.hours).toFixed(1), p.rating ?? "—"])} /> : <div className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">Assign jobs to staff to see performance.</div>}
          <Button size="sm" variant="outline" onClick={() => downloadCsv("staff-performance", data.staff)}><Download /> CSV</Button>
        </Card>
        <div className="lg:col-span-2">
          <Card title="Job profitability">
            {prof.length ? <Table head={["Job", "Invoiced", "Costs", "Hours", "Profit", "Margin", "Profit / hr"]} rows={prof.map((p) => [p.job, money(p.revenue), money(p.costs), p.hours, money(p.profit), `${p.margin}%`, money(p.per_hour)])} /> : <Empty text="Invoice a job to see its profit here." />}
            <Button size="sm" variant="outline" onClick={() => downloadCsv("job-profitability", prof)}><Download /> CSV</Button>
          </Card>
        </div>
      </div>
      )}
    </>
  );
}

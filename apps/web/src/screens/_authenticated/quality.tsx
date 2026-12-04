import { coreRepo } from "@/lib/repos/core";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth, subMonths } from "date-fns";
import { PageHeader } from "@/components/AppShell";
import { Card, Table } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { qk, keys } from "@/lib/queryKeys";

type QualitySummary = { ratings: number[]; months: { m: string; ratings: number[] }[]; staff: { name: string; ratings: number[] }[]; comments: { rating: number; comment: string; job_no: number | null }[]; callbacks: number; warranty: number; rate: number };
import { nps } from "@mrtrady/domain/phase5b";
import { Pager } from "@/components/Pager";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage } from "@mrtrady/domain/paging";

export const Route = createFileRoute("/_authenticated/quality")({
  head: () => ({ meta: [{ title: "Satisfaction & callbacks — Mr Trady" }] }),
  component: Quality,
});

function Quality() {
  // All whole-business figures come from one database calculation (no downloading feedback or jobs).
  const { data: sum } = useQuery({ queryKey: qk.quality, queryFn: async () => unwrap(await coreRepo.qualitySummary()) as unknown as QualitySummary });
  const stats = sum ? { callbacks: sum.callbacks, warranty: sum.warranty, rate: Number(sum.rate) } : undefined;
  const all = nps(sum?.ratings ?? []);
  const months = Array.from({ length: 6 }, (_, i) => startOfMonth(subMonths(new Date(), 5 - i)));
  const trend = months.map((m) => ({ m, ...nps(sum?.months.find((x) => x.m === format(m, "yyyy-MM"))?.ratings ?? []) }));
  const byStaff = new Map<string, number[]>((sum?.staff ?? []).map((x) => [x.name, x.ratings]));
  const cp = usePagedQuery("jobs-callbacks", {}, (a, b) => coreRepo.callbacksPage(a, b));
  const origIds = [...new Set(cp.rows.map((c) => c.callback_of as string))];
  const { data: origs = [] } = useQuery({ queryKey: [keys.jobsCallbackOrigs, origIds], enabled: origIds.length > 0, queryFn: async () => unwrap(await coreRepo.jobNumbers(origIds)) });
  return (
    <>
      <PageHeader title="Satisfaction & callbacks" subtitle="Net Promoter Score from client star ratings (5 = promoter, 4 = passive, 1–3 = detractor)." />
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6 md:grid-cols-4">
        <Stat label="NPS" value={String(all.score)} hint={`${all.count} ratings`} />
        <Stat label="Promoters / passives / detractors" value={`${all.promoters} / ${all.passives} / ${all.detractors}`} />
        <Stat label="Callback rate" value={`${stats?.rate ?? 0}%`} hint={`${stats?.callbacks ?? 0} callback jobs`} />
        <Stat label="Jobs under warranty" value={String(stats?.warranty ?? 0)} />
        <div className="md:col-span-2"><Card title="NPS by month">
          <div className="flex h-40 items-end gap-2">
            {trend.map((t) => (
              <div key={t.m.toISOString()} className="flex flex-1 flex-col items-center gap-1 text-xs">
                <span>{t.count ? t.score : "–"}</span>
                <div className="w-full rounded-t bg-primary" style={{ height: `${t.count ? Math.max(4, (t.score + 100) / 2) : 2}%` }} />
                <span className="text-muted-foreground">{format(t.m, "MMM")}</span>
              </div>
            ))}
          </div>
        </Card></div>
        <div className="md:col-span-2"><Card title="By staff member">
          <Table head={["Staff", "Ratings", "NPS"]} rows={[...byStaff].map(([n, r]) => [n, r.length, nps(r).score])} />
        </Card></div>
        <div className="md:col-span-2"><Card title="Recent comments">
          <ul className="space-y-2 text-sm">{(sum?.comments ?? []).map((f, i) => <li key={i}><b>{"★".repeat(f.rating)}</b> {f.comment} <span className="text-xs text-muted-foreground">— #{f.job_no}</span></li>)}</ul>
        </Card></div>
        <div className="md:col-span-2"><Card title="Callbacks">
          <Table head={["Callback job", "Original job", "Client"]} rows={cp.rows.map((c) => { const o = origs.find((j) => j.id === c.callback_of); return [
            <Link key="c" to="/jobs/$id" params={{ id: c.id }} className="hover:text-primary">#{c.job_no} {c.title}</Link>,
            o ? <Link key="o" to="/jobs/$id" params={{ id: o.id }} className="hover:text-primary">#{o.job_no}</Link> : "—", c.clients?.name ?? "—"]; })} />
          <Pager {...cp} />
        </Card></div>
      </div>
    </>
  );
}
function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <div className="rounded-lg border bg-card p-4"><div className="text-xs uppercase text-muted-foreground">{label}</div><div className="font-display text-3xl font-bold">{value}</div>{hint && <div className="text-xs text-muted-foreground">{hint}</div>}</div>;
}

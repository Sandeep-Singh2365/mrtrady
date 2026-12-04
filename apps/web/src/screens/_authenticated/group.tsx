import { businessRepo } from "@/lib/repos/business";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, useNavigate } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/AppShell";
import { switchOrg } from "@/lib/auth";
import { money } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/group")({
  head: () => ({ meta: [{ title: "All my businesses — Mr Trady" }] }),
  component: Group,
});

function Group() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: rows = [] } = useQuery({ queryKey: [keys.group], queryFn: async () => { const r = await businessRepo.mySummary(); if (r.error) throw r.error; return r.data; } });
  const tot = rows.reduce((a, r) => ({ open: a.open + r.jobs_open, inv: a.inv + Number(r.invoiced_month), paid: a.paid + Number(r.paid_month), out: a.out + Number(r.outstanding) }), { open: 0, inv: 0, paid: 0, out: 0 });
  return (
    <>
      <PageHeader title="All my businesses" subtitle="Combined view of every business you own or manage." actions={<Button variant="outline" onClick={() => navigate({ to: "/onboarding" })}>Add a business</Button>} />
      <div className="space-y-4 p-6">
        <div className="grid gap-3 sm:grid-cols-4">
          {[["Open jobs", tot.open], ["Invoiced this month", money(tot.inv)], ["Paid this month", money(tot.paid)], ["Outstanding", money(tot.out)]].map(([k, v]) => (
            <div key={k} className="rounded-lg border bg-card p-4"><div className="text-xs uppercase text-muted-foreground">{k}</div><div className="text-2xl font-bold">{v}</div></div>
          ))}
        </div>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="stack-table w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-2">Business</th><th className="px-4 py-2">Your role</th><th className="px-4 py-2">Open jobs</th><th className="px-4 py-2">Invoiced (month)</th><th className="px-4 py-2">Paid (month)</th><th className="px-4 py-2">Outstanding</th><th /></tr></thead>
            <tbody className="divide-y">{rows.map((r) => (
              <tr key={r.org_id}><td className="px-4 py-2 font-medium">{r.name}</td><td className="px-4 py-2 capitalize">{r.role}</td><td className="px-4 py-2">{r.jobs_open}</td><td className="px-4 py-2">{money(r.invoiced_month)}</td><td className="px-4 py-2">{money(r.paid_month)}</td><td className="px-4 py-2">{money(r.outstanding)}</td>
                <td className="px-4 py-2"><Button size="sm" variant="outline" onClick={async () => { await switchOrg(r.org_id); qc.clear(); navigate({ to: "/dashboard" }); }}>Open</Button></td></tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </>
  );
}

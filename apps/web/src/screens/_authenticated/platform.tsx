import { supportRepo } from "@/lib/repos/support";
import { platformRepo } from "@/lib/repos/platform";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, useNavigate } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { format } from "date-fns";
import { PageHeader } from "@/components/AppShell";
import { useMe } from "@/lib/auth";
import { mrr, type Plan } from "@mrtrady/domain/saas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useServerFn } from "@/compat/server-fn";
import { resetDemoData } from "@/lib/demo.functions";
import { CompanyDetails, OrgFeatureOverrides, PlanManager } from "@/components/PlanManager";

export const Route = createFileRoute("/_authenticated/platform")({
  head: () => ({ meta: [{ title: "Platform admin — Mr Trady" }] }),
  component: Platform,
});

function Platform() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const { data: rows = [], refetch } = useQuery({ queryKey: [keys.platform], enabled: !!me?.isPlatformAdmin, queryFn: async () => { const [r, d] = await Promise.all([platformRepo.overview(), platformRepo.demoIds()]); if (r.error) throw r.error; const demo = new Set(((d.data ?? []) as unknown as string[]).map((x) => (typeof x === "string" ? x : (x as { platform_demo_ids: string }).platform_demo_ids))); return r.data.map((x) => ({ ...x, is_demo: demo.has(x.id) })); } });
  const resetDemo = useServerFn(resetDemoData);
  const [resetting, setResetting] = useState(false);
  const { data: plans = [] } = useQuery({ queryKey: [keys.plans], queryFn: async () => (await platformRepo.plans()).data ?? [] });
  const { data: coupons = [], refetch: rc } = useQuery({ queryKey: [keys.coupons], enabled: !!me?.isPlatformAdmin, queryFn: async () => (await platformRepo.coupons()).data ?? [] });
  const { data: ann = [], refetch: ra } = useQuery({ queryKey: [keys.announcementsAll], enabled: !!me?.isPlatformAdmin, queryFn: async () => (await platformRepo.announcements()).data ?? [] });
  const [coupon, setCoupon] = useState({ code: "", percent_off: 20, months: 3 });
  const [a, setA] = useState({ title: "", body: "" });
  const { data: grants = [] } = useQuery({ queryKey: [keys.support, "grants"], enabled: !!me?.isPlatformAdmin, queryFn: supportRepo.grants });
  const [featOrg, setFeatOrg] = useState<{ id: string; name: string } | null>(null);

  if (!me?.isPlatformAdmin) return <div className="p-6 text-muted-foreground">This page is only for the platform owner.</div>;

  const upd = async (org: string, p: { _status?: string; _comped?: boolean; _extend_trial_days?: number; _plan?: string }) => {
    const { error } = await platformRepo.updateOrg(org, p);
    if (error) toast.error(error.message); else { toast.success("Updated"); refetch(); }
  };
  const support = async (org: string) => {
    const { error } = await platformRepo.supportAccess(org);
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries();
    toast.success("Support access on — this is recorded in their activity log");
    navigate({ to: "/dashboard" });
  };

  const list = rows.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  const stat = {
    total: rows.filter((r) => !r.is_demo).length,
    trial: rows.filter((r) => r.sub_status === "trialing").length,
    active: rows.filter((r) => r.sub_status === "active" && !r.comped).length,
    pastDue: rows.filter((r) => r.sub_status === "past_due").length,
    canceled: rows.filter((r) => r.sub_status === "canceled").length,
    mrr: mrr(rows, plans as Plan[]),
    users: rows.reduce((s, r) => s + r.members, 0),
  };

  return (
    <>
      <PageHeader title="Platform admin" subtitle="Every business on Mr Trady, their plans and your revenue." />
      <div className="space-y-6 p-6">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
          {[["Businesses", stat.total], ["Monthly revenue", `$${stat.mrr.toLocaleString()}`], ["Paying", stat.active], ["On trial", stat.trial], ["Payment failed", stat.pastDue], ["Cancelled", stat.canceled], ["Users", stat.users]].map(([k, v]) => (
            <div key={k} className="rounded-lg border bg-card p-4"><div className="text-xs uppercase text-muted-foreground">{k}</div><div className="text-2xl font-bold">{v}</div></div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm"><span className="flex-1">Demo businesses are marked <b>Demo</b> and left out of revenue. Reset rebuilds all their sample data (takes about a minute).</span><Button size="sm" variant="outline" disabled={resetting} onClick={async () => { if (!confirm("Rebuild all demo businesses and their sample data?")) return; setResetting(true); try { const r = await resetDemo(); toast.success(`Demo data rebuilt: ${r.rows} records`); refetch(); } catch (e) { toast.error((e as Error).message); } finally { setResetting(false); } }}>{resetting ? "Rebuilding…" : "Reset demo data"}</Button></div>
        <Input placeholder="Search businesses…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="stack-table w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Business</th><th className="px-3 py-2">Plan</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Users</th><th className="px-3 py-2">Jobs</th><th className="px-3 py-2">Last active</th><th className="px-3 py-2">Actions</th></tr></thead>
            <tbody className="divide-y">
              {list.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2"><div className="font-medium">{r.name}{r.is_demo && <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase">Demo</span>}</div><div className="text-xs text-muted-foreground">Joined {format(new Date(r.created_at), "d MMM yyyy")}</div></td>
                  <td className="px-3 py-2"><select className="h-8 rounded border bg-background px-1" value={r.plan_id ?? ""} onChange={(e) => upd(r.id, { _plan: e.target.value })}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td>
                  <td className="px-3 py-2 text-xs">{r.status === "suspended" ? "Suspended" : r.comped ? "Complimentary" : r.sub_status}{r.sub_status === "trialing" && r.trial_ends_at ? ` until ${format(new Date(r.trial_ends_at), "d MMM")}` : ""}</td>
                  <td className="px-3 py-2">{r.members}</td>
                  <td className="px-3 py-2">{r.jobs}</td>
                  <td className="px-3 py-2 text-xs">{r.last_activity ? format(new Date(r.last_activity), "d MMM") : "—"}</td>
                  <td className="px-3 py-2"><div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" onClick={() => upd(r.id, { _extend_trial_days: 14 })}>+14 day trial</Button>
                    <Button size="sm" variant="outline" onClick={() => upd(r.id, { _comped: !r.comped })}>{r.comped ? "Remove free" : "Make free"}</Button>
                    <Button size="sm" variant="outline" onClick={() => upd(r.id, { _status: r.status === "suspended" ? "active" : "suspended" })}>{r.status === "suspended" ? "Unsuspend" : "Suspend"}</Button>
                    <Button size="sm" variant="outline" onClick={() => setFeatOrg({ id: r.id, name: r.name })}>Features</Button>
                    {grants.some((g) => g.id === r.id)
                      ? <Button size="sm" onClick={() => support(r.id)}>Open for support</Button>
                      : <span className="self-center text-xs text-muted-foreground" title="The owner must allow support in Settings > Security">Owner hasn't allowed support</span>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {featOrg && <OrgFeatureOverrides orgId={featOrg.id} orgName={featOrg.name} onClose={() => setFeatOrg(null)} />}
        <PlanManager />
        <CompanyDetails />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-lg border bg-card p-5">
            <h3 className="font-semibold">Coupons</h3>
            <div className="flex flex-wrap gap-2">
              <Input placeholder="CODE" value={coupon.code} onChange={(e) => setCoupon({ ...coupon, code: e.target.value.toUpperCase() })} className="w-32" />
              <Input type="number" aria-label="Percent off" value={coupon.percent_off} onChange={(e) => setCoupon({ ...coupon, percent_off: +e.target.value })} className="w-20" />% off for
              <Input type="number" aria-label="Months" value={coupon.months} onChange={(e) => setCoupon({ ...coupon, months: +e.target.value })} className="w-20" />months
              <Button onClick={async () => { const { error } = await platformRepo.addCoupon(coupon); if (error) toast.error(error.message); else { setCoupon({ ...coupon, code: "" }); rc(); } }}>Add</Button>
            </div>
            <ul className="divide-y text-sm">{coupons.map((c) => <li key={c.code} className="flex justify-between py-1.5"><span className="font-mono">{c.code}</span><span>{c.percent_off}% × {c.months} mo <button className="ml-2 text-xs text-primary" onClick={async () => { await platformRepo.toggleCoupon(c.code, !c.active); rc(); }}>{c.active ? "Turn off" : "Turn on"}</button></span></li>)}</ul>
          </div>
          <div className="space-y-3 rounded-lg border bg-card p-5">
            <h3 className="font-semibold">Announcements to all businesses</h3>
            <Input placeholder="Title" value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} />
            <Textarea placeholder="Message" value={a.body} onChange={(e) => setA({ ...a, body: e.target.value })} />
            <Button onClick={async () => { const { error } = await platformRepo.addAnnouncement(a); if (error) toast.error(error.message); else { setA({ title: "", body: "" }); ra(); } }}>Publish</Button>
            <ul className="divide-y text-sm">{ann.map((x) => <li key={x.id} className="flex justify-between py-1.5"><span>{x.title}</span><button className="text-xs text-primary" onClick={async () => { await platformRepo.toggleAnnouncement(x.id, !x.active); ra(); }}>{x.active ? "Hide" : "Show"}</button></li>)}</ul>
          </div>
        </div>
      </div>
    </>
  );
}

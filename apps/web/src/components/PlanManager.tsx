import { keys } from "@/lib/queryKeys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { plansRepo } from "@/lib/repos/plans";
import { workflows } from "@/lib/repos/workflows";
import type { Tables, TablesUpdate } from "@mrtrady/domain/database.types";
import { useCatalog } from "@/lib/features";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Plan = Tables<"plans">;
const NUM: [keyof Plan, string][] = [
  ["monthly_price", "Monthly $"], ["yearly_price", "Yearly $"], ["included_seats", "Users included"], ["extra_seat_price", "Extra user $/mo"],
  ["included_businesses", "Businesses included"], ["extra_business_price", "Extra business $/mo"], ["multi_business_discount_pct", "Multi-business discount %"],
  ["trial_days", "Trial days"], ["grace_days", "Grace days"], ["sms_included", "Texts included"], ["sort", "Order"],
];

/** Platform owner: create/edit/hide plans, prices, limits and which features each plan includes. Nothing is fixed in code. */
export function PlanManager() {
  const qc = useQueryClient();
  const { data: cat } = useCatalog();
  const [newId, setNewId] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.catalogPlans] }); qc.invalidateQueries({ queryKey: [keys.plans] }); qc.invalidateQueries({ queryKey: [keys.myFeatures] }); };
  if (!cat) return null;
  const has = (plan: string, f: string) => cat.planFeatures.some((x) => x.plan_id === plan && x.feature_key === f);

  async function save(id: string, patch: TablesUpdate<"plans">) {
    try { await plansRepo.save(id, patch); toast.success("Plan saved"); refresh(); } catch (e) { toast.error((e as Error).message); }
  }
  async function toggle(plan: string, f: string) {
    try { await plansRepo.toggleFeature(plan, f, has(plan, f)); refresh(); } catch (e) { toast.error((e as Error).message); }
  }
  async function add() {
    const id = newId.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_");
    if (!id) return;
    try { await plansRepo.create(id, newId.trim(), cat!.plans.length + 1); setNewId(""); toast.success("Plan added — set its prices and features"); refresh(); } catch (e) { toast.error((e as Error).message); }
  }
  async function remove(p: Plan) {
    if (!confirm(`Delete the ${p.name} plan?`)) return;
    try { await plansRepo.remove(p); refresh(); } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="space-y-4 rounded-lg border bg-card p-5">
      <div>
        <h3 className="font-semibold">Plans & features</h3>
        <p className="text-xs text-muted-foreground">Change prices, limits and what each plan includes. Changes apply straight away to every business on that plan. New plans or price changes also need matching prices in your payment provider before customers can pay for them.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="stack-table w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground">
            <tr><th className="py-2 pr-3">Setting</th>{cat.plans.map((p) => <th key={p.id} className="min-w-36 px-2">{p.id}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            <tr><td className="py-1.5 pr-3">Name</td>{cat.plans.map((p) => <td key={p.id} className="px-2"><Input className="h-8" defaultValue={p.name} onBlur={(e) => e.target.value !== p.name && save(p.id, { name: e.target.value })} /></td>)}</tr>
            {NUM.map(([k, l]) => (
              <tr key={k}><td className="py-1.5 pr-3">{l}</td>{cat.plans.map((p) => <td key={p.id} className="px-2"><Input className="h-8" type="number" step="any" defaultValue={Number(p[k] ?? 0)} onBlur={(e) => Number(e.target.value) !== Number(p[k]) && save(p.id, { [k]: Number(e.target.value) } as TablesUpdate<"plans">)} /></td>)}</tr>
            ))}
            <tr><td className="py-1.5 pr-3">Shown to customers</td>{cat.plans.map((p) => <td key={p.id} className="px-2"><input type="checkbox" aria-label={`${p.name} active`} checked={p.active} onChange={(e) => save(p.id, { active: e.target.checked })} /></td>)}</tr>
            <tr><td className="py-1.5 pr-3">Plan for new sign-ups</td>{cat.plans.map((p) => <td key={p.id} className="px-2"><input type="radio" name="default-plan" aria-label={`${p.name} default`} checked={p.is_default} onChange={async () => { try { await workflows.setDefaultPlan(p.id); toast.success("Default plan saved"); refresh(); } catch (e) { toast.error((e as Error).message); } }} /></td>)}</tr>
            <tr className="bg-muted/50"><td colSpan={cat.plans.length + 1} className="py-1.5 text-xs font-semibold uppercase text-muted-foreground">Features included</td></tr>
            {cat.features.map((f) => (
              <tr key={f.key}><td className="py-1 pr-3" title={f.description ?? ""}>{f.name}</td>{cat.plans.map((p) => <td key={p.id} className="px-2"><input type="checkbox" aria-label={`${p.name} ${f.name}`} checked={has(p.id, f.key)} onChange={() => toggle(p.id, f.key)} /></td>)}</tr>
            ))}
            <tr><td /> {cat.plans.map((p) => <td key={p.id} className="px-2 py-2"><button className="text-xs text-destructive" onClick={() => remove(p)}>Delete plan</button></td>)}</tr>
          </tbody>
        </table>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input placeholder="New plan name, e.g. Enterprise" value={newId} onChange={(e) => setNewId(e.target.value)} className="max-w-xs" />
        <Button type="submit" size="sm">Add plan</Button>
      </form>
    </div>
  );
}

/** Give one business a feature (deal or trial) or take one away, regardless of its plan. */
export function OrgFeatureOverrides({ orgId, orgName, onClose }: { orgId: string; orgName: string; onClose: () => void }) {
  const { data: cat } = useCatalog();
  const { data: rows = [], refetch } = useQuery({ queryKey: [keys.orgOverrides, orgId], queryFn: () => plansRepo.overrides(orgId) });
  async function set(key: string, v: string) {
    try { await plansRepo.setOverride(orgId, key, v); refetch(); } catch (e) { toast.error((e as Error).message); }
  }
  return (
    <div className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex items-center justify-between"><h3 className="font-semibold">Feature exceptions for {orgName}</h3><button className="text-sm text-primary" onClick={onClose}>Close</button></div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {cat?.features.map((f) => { const r = rows.find((x) => x.feature_key === f.key); return (
          <label key={f.key} className="flex items-center justify-between gap-2 text-sm">{f.name}
            <select className="h-8 rounded border bg-background px-1" value={r ? (r.enabled ? "on" : "off") : ""} onChange={(e) => set(f.key, e.target.value)}><option value="">As per plan</option><option value="on">Always on</option><option value="off">Always off</option></select>
          </label>); })}
      </div>
    </div>
  );
}

/** Company details shown on the legal pages and email footers. */
export function CompanyDetails() {
  const { data, refetch } = useQuery({ queryKey: [keys.platformSettings], queryFn: plansRepo.company });
  if (!data) return null;
  const fields: [keyof typeof data, string][] = [["legal_name", "Legal name"], ["trading_name", "Trading name"], ["abn", "ABN"], ["acn", "ACN"], ["address", "Address"], ["support_email", "Support email"], ["phone", "Phone"]];
  return (
    <div className="space-y-3 rounded-lg border bg-card p-5">
      <h3 className="font-semibold">Your company details</h3>
      <p className="text-xs text-muted-foreground">Shown on the terms and privacy pages.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {fields.map(([k, l]) => <label key={k} className="text-sm">{l}<Input defaultValue={(data[k] as string) ?? ""} onBlur={async (e) => { try { await plansRepo.saveCompany({ [k]: e.target.value || null }); toast.success("Saved"); refetch(); } catch (err) { toast.error((err as Error).message); } }} /></label>)}
      </div>
    </div>
  );
}

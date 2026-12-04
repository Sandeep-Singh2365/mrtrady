import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { materialsRepo } from "@/lib/repos/fieldWork";
import { jobServicesRepo } from "@/lib/repos/jobServices";
import { workflows } from "@/lib/repos/workflows";
import { saveOrQueue } from "@/lib/offline";
import { unwrap } from "@/lib/data";
import { money, pricingSummary, type DiscountMode } from "@mrtrady/domain/money";
import { toast } from "@/lib/toast";
import { ServicePicker } from "@/components/ServicePicker";
import { DiscountInput, TotalsRows } from "@/components/PricingTotals";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";

type JobPricing = { id: string; discount_type: string; discount_value: number; deposit_amount: number; deposit_method: string | null };

/** On-job "Services & pricing" card — services list, + add another, $/% discount, GST, deposit and balance. */
export function ServicesPricingCard({ job, taxRate, seePricing, onChange }: { job: JobPricing; taxRate: number; seePricing: boolean; onChange: () => void }) {
  const qc = useQueryClient();
  const key = ["materials", job.id];
  const { data = [] } = useQuery({ queryKey: key, queryFn: async () => unwrap(await materialsRepo.list(job.id)) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const [disc, setDisc] = useState<{ mode: DiscountMode; value: number }>({ mode: (job.discount_type as DiscountMode) || "amount", value: Number(job.discount_value || 0) });
  const [dep, setDep] = useState({ amount: Number(job.deposit_amount || 0), method: job.deposit_method ?? "" });
  useEffect(() => { setDisc({ mode: (job.discount_type as DiscountMode) || "amount", value: Number(job.discount_value || 0) }); setDep({ amount: Number(job.deposit_amount || 0), method: job.deposit_method ?? "" }); }, [job.discount_type, job.discount_value, job.deposit_amount, job.deposit_method]);
  const s = pricingSummary(data, taxRate, disc.mode, disc.value, dep.amount);
  const dirty = disc.mode !== job.discount_type || disc.value !== Number(job.discount_value || 0) || dep.amount !== Number(job.deposit_amount || 0) || (dep.method || null) !== job.deposit_method;

  async function add(l: { item_id: string | null; description: string; unit_price: number; cost_price: number }) {
    const r = await saveOrQueue({ kind: "insert", table: "job_materials", values: { job_id: job.id, item_id: l.item_id, description: l.description, qty: 1, unit_price: l.unit_price, cost_price: l.cost_price } });
    if (r === "queued") toast.info(`No signal — ${l.description} saved on this phone, will sync later`);
    else if (r !== "saved") toast.error(r);
    else refresh();
  }
  async function setLine(id: string, patch: { qty?: number; unit_price?: number }) {
    const { error } = await materialsRepo.setLine(id, patch);
    if (error) toast.error(error.message); refresh();
  }
  async function savePricing() {
    if (disc.mode === "percent" && disc.value > 100) { toast.error("Percentage discount can't be more than 100%"); return; }
    const { error } = await jobServicesRepo.updatePricing(job.id, { discount_type: disc.mode, discount_value: disc.value, deposit_amount: dep.amount, deposit_method: dep.method || null });
    if (error) { toast.error(error.message); return; }
    toast.success("Pricing saved"); onChange();
  }
  async function toInvoice() {
    try { await workflows.addMaterialsToInvoice(job.id); toast.success("Added to invoice"); refresh(); } catch (e) { toast.error(e); }
  }

  return (
    <section className="rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Services & pricing</h3>
        {seePricing && data.some((m) => !m.invoiced) && <Button size="sm" variant="outline" onClick={toInvoice}>Add to open invoice</Button>}
      </div>
      <ul className="mt-3 divide-y">
        {data.map((m) => (
          <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 text-sm">
            <div className="min-w-0">
              <div className="truncate font-medium">{m.description}</div>
              {m.invoiced && <span className="text-xs text-muted-foreground">on invoice</span>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Input aria-label={`Quantity for ${m.description}`} type="number" step="0.25" min="0" className="h-9 w-16" defaultValue={m.qty} disabled={m.invoiced} onBlur={(e) => Number(e.target.value) !== Number(m.qty) && setLine(m.id, { qty: Number(e.target.value) })} />
              {seePricing && <Input aria-label={`Price for ${m.description}`} type="number" step="0.01" min="0" className="h-9 w-24 text-right" defaultValue={m.unit_price} disabled={m.invoiced} onBlur={(e) => Number(e.target.value) !== Number(m.unit_price) && setLine(m.id, { unit_price: Number(e.target.value) })} />}
              {!m.invoiced && <button type="button" aria-label={`Remove ${m.description}`} className="grid h-9 w-9 place-items-center rounded-md text-muted-foreground hover:bg-accent" onClick={async () => { await materialsRepo.remove(m.id); refresh(); }}><Trash2 className="h-4 w-4" /></button>}
            </div>
          </li>
        ))}
        {data.length === 0 && <li className="py-2 text-sm text-muted-foreground">No services yet — add what you're doing below.</li>}
      </ul>
      <div className="mt-3 rounded-md border border-dashed p-3">
        <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">+ Add another service</div>
        <ServicePicker onPick={add} showPrices={seePricing} />
      </div>
      {seePricing && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-3 text-sm">
            <label className="flex items-center justify-between gap-2">Discount<DiscountInput compact mode={disc.mode} value={disc.value} onChange={(mode, value) => setDisc({ mode, value })} /></label>
            <label className="flex items-center justify-between gap-2">Deposit / prepaid<Input aria-label="Deposit amount" type="number" min="0" step="0.01" className="h-8 w-28 text-right" value={dep.amount} onChange={(e) => setDep({ ...dep, amount: Number(e.target.value) })} /></label>
            <label className="flex items-center justify-between gap-2">Paid by
              <select aria-label="Deposit method" className="h-8 rounded-md border bg-background px-2 text-sm" value={dep.method} onChange={(e) => setDep({ ...dep, method: e.target.value })}>
                <option value="">—</option><option value="cash">Cash</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="payid">PayID</option>
              </select>
            </label>
            {dirty && <Button size="sm" onClick={savePricing}>Save pricing</Button>}
          </div>
          <div className="rounded-md bg-muted p-3"><TotalsRows s={s} /><p className="mt-2 text-xs text-muted-foreground">Discount and deposit carry onto the invoice. {money(s.balance)} left to pay.</p></div>
        </div>
      )}
    </section>
  );
}

import { isRequired, isVisible, missingRequired, type Rules } from "@/lib/conditionalForms";
import { keys } from "@/lib/queryKeys";
import { cachedRead } from "@/lib/offline-cache";
import { useMe } from "@/lib/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { Trash2 } from "lucide-react";
import { expensesRepo, jobFormsRepo, recurringRepo } from "@/lib/repos/fieldWork";
import { saveOrQueue } from "@/lib/offline";
import { unwrap } from "@/lib/data";
import { money } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";

type Field = { id: string; label: string; kind: string; sort: number; rules?: unknown };
const asC = (f: Field) => ({ key: f.id, label: f.label, kind: "text" as const, rules: (f.rules ?? {}) as Rules });

/** Forms & checklists attached to a job. Staff can fill in; office can attach. */
export function JobForms({ jobId, isOffice }: { jobId: string; isOffice: boolean }) {
  const qc = useQueryClient();
  const key = ["job-forms", jobId];
  const { data: me } = useMe();
  const { data: jf = [] } = useQuery({ queryKey: key, enabled: !!me, queryFn: () => cachedRead({ userId: me?.id, orgId: me?.orgId }, key, async () => unwrap(await jobFormsRepo.forJob(jobId))) });
  const { data: forms = [] } = useQuery({ queryKey: [keys.forms], enabled: isOffice, queryFn: async () => unwrap(await jobFormsRepo.forms()) });
  const [pick, setPick] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  async function setAnswer(id: string, answers: Record<string, unknown>, fid: string, v: unknown) {
    const base = (jf.find((x) => x.id === id) as { updated_at?: string } | undefined)?.updated_at ?? null;
    qc.setQueryData(key, (old: unknown) => Array.isArray(old) ? old.map((x) => (x.id === id ? { ...x, answers: { ...answers, [fid]: v } } : x)) : old);
    const r = await saveOrQueue({ kind: "update", table: "job_forms", values: { answers: { ...answers, [fid]: v } }, match: { id }, baseUpdatedAt: base });
    if (r === "queued") toast.info("No signal — saved on this phone, will sync later");
    else if (r !== "saved") toast.error(r);
    else refresh();
  }

  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Forms & checklists</h3>
        {isOffice && (
          <div className="flex gap-2">
            <select className="h-8 rounded-md border bg-background px-2 text-sm" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Attach form…</option>{forms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <Button size="sm" variant="outline" disabled={!pick} onClick={async () => { await jobFormsRepo.attach(jobId, pick); setPick(""); refresh(); }}>Attach</Button>
          </div>
        )}
      </div>
      {jf.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No forms attached.</p>}
      <div className="mt-3 space-y-4">
        {jf.map((j) => {
          const answers = (j.answers ?? {}) as Record<string, unknown>;
          const all = [...((j.forms?.form_fields ?? []) as Field[])].sort((a, b) => a.sort - b.sort);
          const fields = all.filter((f) => isVisible(asC(f), answers));
          const missing = missingRequired(all.map(asC), answers);
          return (
            <div key={j.id} className="rounded-md border p-3">
              <div className="flex items-center justify-between">
                <div className="font-medium">{j.forms?.name}</div>
                {j.completed_at ? <span className="text-xs text-success">Completed {format(new Date(j.completed_at), "d MMM")}</span> :
                  <Button size="sm" onClick={async () => { if (missing.length) { toast.error(`Still needed: ${missing.join(", ")}`); return; } await jobFormsRepo.complete(j.id); refresh(); toast.success("Form completed"); }}>Mark complete</Button>}
              </div>
              <div className="mt-2 space-y-2">
                {fields.map((f) => (
                  <label key={f.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>{f.label}{isRequired(asC(f), answers) && <span className="text-destructive"> *</span>}</span>
                    {f.kind === "checkbox" && <Checkbox checked={!!answers[f.id]} onCheckedChange={(v) => setAnswer(j.id, answers, f.id, !!v)} />}
                    {f.kind === "yesno" && (
                      <div className="flex gap-1">{["Yes", "No"].map((o) => <Button key={o} size="sm" variant={answers[f.id] === o ? "default" : "outline"} onClick={(e) => { e.preventDefault(); setAnswer(j.id, answers, f.id, o); }}>{o}</Button>)}</div>
                    )}
                    {(f.kind === "text" || f.kind === "number") && <Input className="max-w-xs" type={f.kind} defaultValue={String(answers[f.id] ?? "")} onBlur={(e) => setAnswer(j.id, answers, f.id, e.target.value)} />}
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Material costs and other expenses recorded against a job. */
export function JobCosts({ jobId }: { jobId: string }) {
  const qc = useQueryClient();
  const key = ["job-costs", jobId];
  const { data: rows = [] } = useQuery({ queryKey: key, queryFn: async () => unwrap(await expensesRepo.forJob(jobId)) });
  const [desc, setDesc] = useState("");
  const [amt, setAmt] = useState("");
  const total = rows.reduce((s, r) => s + Number(r.amount), 0);
  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="flex justify-between"><h3 className="font-semibold">Job costs</h3><span className="text-sm text-muted-foreground">{money(total)} ex tax</span></div>
      <ul className="mt-2 space-y-1 text-sm">
        {rows.map((r) => <li key={r.id} className="flex justify-between"><span>{r.description}</span><span className="flex items-center gap-2">{money(r.amount)}<button aria-label="Remove cost" onClick={async () => { await expensesRepo.remove(r.id); qc.invalidateQueries({ queryKey: key }); }}><Trash2 className="h-3.5 w-3.5" /></button></span></li>)}
      </ul>
      <form className="mt-2 flex gap-2" onSubmit={async (e) => {
        e.preventDefault(); if (!desc || !amt) return;
        const a = Number(amt);
        await expensesRepo.insert({ job_id: jobId, description: desc, amount: a, tax: Math.round(a * 10) / 100 });
        setDesc(""); setAmt(""); qc.invalidateQueries({ queryKey: key });
      }}>
        <Input placeholder="e.g. Copper pipe from supplier" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <Input type="number" step="0.01" placeholder="Ex tax" className="w-28" value={amt} onChange={(e) => setAmt(e.target.value)} />
        <Button type="submit" variant="outline">Add</Button>
      </form>
    </section>
  );
}

/** Make a job repeat. */
export function JobRecurring({ jobId, start }: { jobId: string; start: string | null }) {
  const qc = useQueryClient();
  const key = ["job-recurring", jobId];
  const { data: rule } = useQuery({ queryKey: key, queryFn: async () => (await recurringRepo.forJob(jobId)).data });
  const [unit, setUnit] = useState("week");
  const [every, setEvery] = useState("1");
  const [end, setEnd] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  return (
    <section className="space-y-2 rounded-lg border bg-card p-5">
      <h3 className="font-semibold">Repeat job</h3>
      {rule ? (
        <>
          <p className="text-sm">Every {rule.every} {rule.unit}(s){rule.end_date ? ` until ${rule.end_date}` : ""}. Next: {rule.next_date}.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={async () => { await recurringRepo.setActive(rule.id, !rule.active); refresh(); }}>{rule.active ? "Pause" : "Resume"}</Button>
            <Button size="sm" variant="ghost" onClick={async () => { await recurringRepo.remove(rule.id); refresh(); }}>Stop repeating</Button>
          </div>
        </>
      ) : (
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault();
          if (!start) { toast.error("Schedule the job first"); return; }
          const n = Math.max(1, Number(every));
          const base = new Date(start);
          const next = unit === "month" ? new Date(base.getFullYear(), base.getMonth() + n, base.getDate()) : new Date(base.getTime() + n * 7 * 86400000);
          const { error } = await recurringRepo.insert({ job_id: jobId, unit, every: n, next_date: format(next, "yyyy-MM-dd"), end_date: end || null });
          if (error) toast.error(error.message); else { toast.success("Job will repeat"); refresh(); }
        }}>
          <div className="flex items-center gap-2 text-sm">Every <Input type="number" min={1} className="w-16" value={every} onChange={(e) => setEvery(e.target.value)} />
            <select className="h-9 rounded-md border bg-background px-2" value={unit} onChange={(e) => setUnit(e.target.value)}><option value="week">week(s)</option><option value="month">month(s)</option></select>
          </div>
          <label className="block text-xs text-muted-foreground">Until (optional)<Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          <Button size="sm" type="submit">Set up repeat</Button>
        </form>
      )}
    </section>
  );
}

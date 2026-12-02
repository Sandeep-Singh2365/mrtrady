import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CloudSun, FlaskConical, ClipboardCheck, Calculator } from "lucide-react";
import { toast } from "@/lib/toast";
import { fieldPlusRepo } from "@/lib/repos/fieldPlus";
import { coreRepo } from "@/lib/repos/core";
import { jobScreenRepo } from "@/lib/repos/jobDetail";
import { orgPath } from "@/lib/data";
import { keys } from "@/lib/queryKeys";
import { currentWeather, geocode } from "@/lib/geo";
import { getPosition } from "@/lib/location";
import { sprayWarnings, dilution, concentrateForTank, mixForArea, activeApplied } from "@/lib/compliance";
import { COMPLIANCE_FORMS, formByKind } from "@/lib/complianceForms";
import { isRequired, missingRequired, pruneHidden, visibleFields, type Answers, type CField } from "@/lib/conditionalForms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/Modal";

/** Renders any conditional form; hidden branches disappear and required marks update as you answer. */
export function ConditionalForm({ fields, value, onChange, onPhoto }: { fields: CField[]; value: Answers; onChange: (a: Answers) => void; onPhoto?: (key: string, file: File) => Promise<void> }) {
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-3">
      {visibleFields(fields, value).map((f) => {
        const req = isRequired(f, value);
        const id = `cf-${f.key}`;
        const v = value[f.key];
        return (
          <div key={f.key} className="space-y-1">
            <Label htmlFor={id}>{f.label}{req && <span className="text-destructive"> *</span>}</Label>
            {f.kind === "yesno" ? (
              <div className="flex gap-2" role="radiogroup" aria-label={f.label}>
                {["yes", "no"].map((o) => <Button key={o} type="button" size="sm" variant={v === o ? "default" : "outline"} onClick={() => set(f.key, o)}>{o === "yes" ? "Yes" : "No"}</Button>)}
              </div>
            ) : f.kind === "select" ? (
              <select id={id} className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)}>
                <option value="">Choose…</option>{(f.options ?? []).map((o) => <option key={o}>{o}</option>)}
              </select>
            ) : f.kind === "textarea" ? (
              <Textarea id={id} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} />
            ) : f.kind === "check" ? (
              <input id={id} type="checkbox" className="h-5 w-5" checked={!!v} onChange={(e) => set(f.key, e.target.checked)} />
            ) : f.kind === "photo" ? (
              <div className="flex items-center gap-2">
                <input id={id} type="file" accept="image/*" capture="environment" onChange={async (e) => { const file = e.target.files?.[0]; if (file && onPhoto) await onPhoto(f.key, file); }} />
                {v ? <span className="text-xs text-success">Photo attached</span> : null}
              </div>
            ) : (
              <Input id={id} type={f.kind === "number" ? "number" : f.kind === "date" ? "date" : "text"} inputMode={f.kind === "number" ? "decimal" : undefined} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} />
            )}
            {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
          </div>
        );
      })}
    </div>
  );
}

/** Field calculator: label rate, dilution, area mix, active constituent. */
export function ChemCalculator() {
  const [t, setT] = useState({ rate: "", tank: "", cpct: "", tpct: "", dtank: "", area: "", lp100: "", gpl: "", ml: "" });
  const n = (s: string) => Number(s) || 0;
  const d = dilution(n(t.cpct), n(t.tpct), n(t.dtank));
  const field = (k: keyof typeof t, label: string) => (
    <label className="space-y-1 text-sm"><span className="text-muted-foreground">{label}</span>
      <Input inputMode="decimal" type="number" value={t[k]} onChange={(e) => setT({ ...t, [k]: e.target.value })} /></label>
  );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2 rounded-lg border p-4"><h4 className="font-semibold">Tank mix from label rate</h4>
        <div className="grid grid-cols-2 gap-2">{field("rate", "Label rate (mL per L)")}{field("tank", "Tank size (L)")}</div>
        <p className="text-lg font-bold">{concentrateForTank(n(t.rate), n(t.tank))} mL concentrate</p></div>
      <div className="space-y-2 rounded-lg border p-4"><h4 className="font-semibold">Dilution (% to %)</h4>
        <div className="grid grid-cols-3 gap-2">{field("cpct", "Product %")}{field("tpct", "Target %")}{field("dtank", "Tank (L)")}</div>
        <p className="text-lg font-bold">{d ? `${d.concentrate} L product + ${d.water} L water` : "Enter valid values"}</p></div>
      <div className="space-y-2 rounded-lg border p-4"><h4 className="font-semibold">Spray volume for an area</h4>
        <div className="grid grid-cols-2 gap-2">{field("area", "Area (m²)")}{field("lp100", "Rate (L per 100 m²)")}</div>
        <p className="text-lg font-bold">{mixForArea(n(t.area), n(t.lp100))} L of mix</p></div>
      <div className="space-y-2 rounded-lg border p-4"><h4 className="font-semibold">Active constituent applied</h4>
        <div className="grid grid-cols-2 gap-2">{field("gpl", "Active (g per L)")}{field("ml", "Product used (mL)")}</div>
        <p className="text-lg font-bold">{activeApplied(n(t.gpl), n(t.ml))} g active</p></div>
    </div>
  );
}

/** Weather capture, chemical records and ready-made compliance forms for a job. */
export function JobCompliance({ jobId, siteId, address }: { jobId: string; siteId: string | null; address: string | null }) {
  const qc = useQueryClient();
  const wKey = [keys.weather, jobId];
  const cKey = [keys.weather, "chem", jobId];
  const { data: weather = [] } = useQuery({ queryKey: wKey, queryFn: () => fieldPlusRepo.weather(jobId) });
  const { data: chems = [] } = useQuery({ queryKey: cKey, queryFn: () => fieldPlusRepo.chemicals(jobId) });
  const [busy, setBusy] = useState(false);
  const [chem, setChem] = useState({ product: "", active_ingredient: "", apvma_no: "", batch_no: "", dilution: "", rate: "", amount_used: "", area: "", target_pest: "", method: "" });
  const [formKind, setFormKind] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [calc, setCalc] = useState(false);
  const latest = weather[0];
  const warnings = latest ? sprayWarnings({ wind_kmh: Number(latest.wind_kmh), rain_mm: Number(latest.rain_mm ?? 0), temp_c: Number(latest.temp_c) }) : [];

  async function capture() {
    setBusy(true);
    try {
      let p: { lat: number; lng: number } | null = null;
      const s = siteId ? await fieldPlusRepo.siteCoords(siteId) : null;
      if (s?.lat != null && s.lng != null) p = { lat: s.lat, lng: s.lng };
      if (!p && address) p = await geocode(address);
      if (!p) { const pos = await getPosition(); if (pos) p = { lat: pos.coords.latitude, lng: pos.coords.longitude }; }
      if (!p) { toast.error("Couldn't find the site location"); return; }
      const w = await currentWeather(p);
      if (!w) { toast.error("Weather service didn't answer — try again"); return; }
      await fieldPlusRepo.addWeather({ job_id: jobId, ...w, lat: p.lat, lng: p.lng });
      qc.invalidateQueries({ queryKey: wKey });
      const warn = sprayWarnings(w);
      warn.length ? toast.error(warn[0]!) : toast.success("Weather recorded");
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  async function addChem() {
    if (!chem.product.trim()) { toast.error("Enter the product name"); return; }
    try { await fieldPlusRepo.addChemical({ job_id: jobId, ...chem }); setChem({ product: "", active_ingredient: "", apvma_no: "", batch_no: "", dilution: "", rate: "", amount_used: "", area: "", target_pest: "", method: "" }); qc.invalidateQueries({ queryKey: cKey }); toast.success("Chemical recorded"); }
    catch (e) { toast.error(e); }
  }
  const form = formKind ? formByKind(formKind) : null;
  async function saveForm() {
    if (!form) return;
    const missing = missingRequired(form.fields, answers);
    if (missing.length) { toast.error(`Still needed: ${missing.join(", ")}`); return; }
    const clean = pruneHidden(form.fields, answers);
    const { error } = await coreRepo.createCertificate({ job_id: jobId, kind: form.standard, data: { form: form.kind, title: form.title, answers: clean, weather: latest ?? null, chemicals: chems } as never, issued_on: new Date().toISOString().slice(0, 10) });
    if (error) { toast.error(error.message); return; }
    toast.success(`${form.title} saved — find it under Certificates`);
    setFormKind(null); setAnswers({});
  }
  async function photo(key: string, file: File) {
    const path = await orgPath(`${jobId}/form-${Date.now()}-${file.name}`);
    const up = await jobScreenRepo.uploadFile(path, file, file.type || "image/jpeg");
    if (up.error) { toast.error(up.error.message); return; }
    setAnswers((a) => ({ ...a, [key]: path }));
  }

  return (
    <section className="space-y-4 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Compliance & chemicals</h3>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={capture}><CloudSun /> {busy ? "Getting weather…" : "Capture weather"}</Button>
          <Button size="sm" variant="outline" onClick={() => setCalc(true)}><Calculator /> Calculator</Button>
        </div>
      </div>
      {latest && (
        <div className="rounded-md bg-muted p-3 text-sm">
          <div>{Number(latest.temp_c)}°C · wind {Number(latest.wind_kmh)} km/h ({Math.round(Number(latest.wind_dir))}°) · humidity {Number(latest.humidity)}% · rain {Number(latest.rain_mm ?? 0)} mm</div>
          <div className="text-xs text-muted-foreground">Captured {new Date(latest.captured_at).toLocaleString("en-AU")}</div>
          {warnings.map((w) => <div key={w} className="mt-1 flex items-center gap-1 font-medium text-destructive"><AlertTriangle className="h-4 w-4" />{w}</div>)}
        </div>
      )}
      <div className="space-y-2">
        <h4 className="flex items-center gap-1 text-sm font-semibold"><FlaskConical className="h-4 w-4" /> Chemicals applied</h4>
        {chems.map((c) => (
          <div key={c.id} className="flex items-start justify-between gap-2 rounded-md border p-2 text-sm">
            <div><b>{c.product}</b> {c.active_ingredient && `(${c.active_ingredient})`}<div className="text-xs text-muted-foreground">{[c.apvma_no && `APVMA ${c.apvma_no}`, c.batch_no && `Batch ${c.batch_no}`, c.dilution, c.rate, c.amount_used, c.area, c.target_pest, c.method].filter(Boolean).join(" · ")}</div></div>
            <button className="text-xs text-destructive" onClick={async () => { await fieldPlusRepo.deleteChemical(c.id); qc.invalidateQueries({ queryKey: cKey }); }}>Remove</button>
          </div>
        ))}
        <div className="grid gap-2 sm:grid-cols-3">
          {([["product", "Product *"], ["active_ingredient", "Active ingredient"], ["apvma_no", "APVMA reg. no."], ["batch_no", "Batch no."], ["dilution", "Dilution (e.g. 2.5 mL/L)"], ["rate", "Application rate"], ["amount_used", "Amount used"], ["area", "Area treated"], ["target_pest", "Target pest"], ["method", "Method (spray, dust, bait…)"]] as const).map(([k, l]) => (
            <Input key={k} aria-label={l} placeholder={l} value={chem[k]} onChange={(e) => setChem({ ...chem, [k]: e.target.value })} />
          ))}
        </div>
        <Button size="sm" onClick={addChem}>Add chemical record</Button>
      </div>
      <div className="space-y-2">
        <h4 className="flex items-center gap-1 text-sm font-semibold"><ClipboardCheck className="h-4 w-4" /> Ready-made forms</h4>
        <div className="flex flex-wrap gap-2">{COMPLIANCE_FORMS.map((f) => <Button key={f.kind} size="sm" variant="outline" onClick={() => { setFormKind(f.kind); setAnswers({}); }}>{f.title}</Button>)}</div>
      </div>
      <Modal open={!!form} onClose={() => setFormKind(null)} title={form?.title ?? ""}>
        {form && <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
          {latest && <p className="text-xs text-muted-foreground">Weather and {chems.length} chemical record(s) are attached automatically.</p>}
          <ConditionalForm fields={form.fields} value={answers} onChange={setAnswers} onPhoto={photo} />
          <Button className="w-full" onClick={saveForm}>Save form</Button>
        </div>}
      </Modal>
      <Modal open={calc} onClose={() => setCalc(false)} title="Chemical calculator"><div className="max-h-[70vh] overflow-y-auto"><ChemCalculator /></div></Modal>
    </section>
  );
}

type CertData = { form?: string; title?: string; answers?: Answers; weather?: { temp_c?: number; wind_kmh?: number; humidity?: number; rain_mm?: number; captured_at?: string } | null; chemicals?: { product: string; active_ingredient?: string | null; apvma_no?: string | null; batch_no?: string | null; rate?: string | null; amount_used?: string | null; area?: string | null }[] };

/** Printable body for a certificate: compliance forms show labelled answers, weather and chemicals. */
export function CertificateBody({ data }: { data: unknown }) {
  const d = (data ?? {}) as CertData & Record<string, unknown>;
  const form = d.form ? formByKind(d.form) : null;
  if (!form) {
    return <>{Object.entries(d).map(([k, v]) => <div key={k} className="flex justify-between border-b py-1 text-sm"><span>{k}</span><span className="font-medium">{typeof v === "object" ? JSON.stringify(v) : String(v ?? "")}</span></div>)}</>;
  }
  const a = d.answers ?? {};
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{form.title}</p>
      {visibleFields(form.fields, a).map((f) => (
        <div key={f.key} className="flex justify-between gap-4 border-b py-1 text-sm"><span>{f.label}</span><span className="text-right font-medium">{f.kind === "photo" ? (a[f.key] ? "Photo on file" : "—") : a[f.key] === "yes" ? "Yes" : a[f.key] === "no" ? "No" : String(a[f.key] ?? "—")}</span></div>
      ))}
      {d.weather && <p className="text-sm"><b>Weather at time of work:</b> {d.weather.temp_c}°C, wind {d.weather.wind_kmh} km/h, humidity {d.weather.humidity}%, rain {d.weather.rain_mm ?? 0} mm</p>}
      {!!d.chemicals?.length && (
        <table className="stack-table w-full text-left text-xs"><thead><tr className="border-b"><th>Product</th><th>Active</th><th>APVMA</th><th>Batch</th><th>Rate</th><th>Used</th><th>Area</th></tr></thead>
          <tbody>{d.chemicals.map((c, i) => <tr key={i} className="border-b"><td>{c.product}</td><td>{c.active_ingredient}</td><td>{c.apvma_no}</td><td>{c.batch_no}</td><td>{c.rate}</td><td>{c.amount_used}</td><td>{c.area}</td></tr>)}</tbody></table>
      )}
    </div>
  );
}

import { keys } from "@/lib/queryKeys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { FileText, Download } from "lucide-react";
import { jobDetailRepo, jobFormsRepo, storageRepo } from "@/lib/repos/fieldWork";
import { orgPath, signedUrl, unwrap, useSettings } from "@/lib/data";
import { FORM_LIBRARY, type FormField, type FormTemplate } from "@/lib/formLibrary";
import { SignaturePad } from "@/components/SignaturePad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Answers = Record<string, string | boolean | string[][]>;

async function buildPdf(t: FormTemplate, a: Answers, sigs: Record<string, Blob>, header: { name: string; abn?: string | null | undefined; jobTitle: string }) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]);
  let y = 800;
  const M = 40, W = 515;
  const need = (h: number) => { if (y - h < 50) { page = pdf.addPage([595, 842]); y = 800; } };
  const text = (s: string, x: number, size = 10, f = font) => page.drawText(s.replace(/[^\x20-\x7E]/g, "?"), { x, y, size, font: f, color: rgb(0.1, 0.1, 0.1) });
  const wrap = (s: string, width: number, size = 10) => {
    const out: string[] = [];
    for (const para of s.split("\n")) {
      let line = "";
      for (const w of para.split(" ")) {
        const next = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(next.replace(/[^\x20-\x7E]/g, "?"), size) > width) { out.push(line); line = w; } else line = next;
      }
      out.push(line);
    }
    return out;
  };
  page.drawRectangle({ x: M, y: y - 8, width: W, height: 34, color: rgb(0.93, 0.93, 0.93) });
  y += 8; text(t.name.toUpperCase(), M + 8, 14, bold); y -= 16;
  text(`${header.name}${header.abn ? ` - ABN ${header.abn}` : ""}   |   Job: ${header.jobTitle}   |   ${new Date().toLocaleDateString("en-AU")}`, M + 8, 9);
  y -= 30;
  for (const f of t.fields) {
    if (f.type === "heading") { need(28); y -= 6; text(f.label, M, 12, bold); page.drawLine({ start: { x: M, y: y - 4 }, end: { x: M + W, y: y - 4 }, thickness: 0.5 }); y -= 20; continue; }
    if (f.type === "check") { need(16); page.drawRectangle({ x: M, y: y - 2, width: 10, height: 10, borderWidth: 0.8, borderColor: rgb(0, 0, 0) }); if (a[f.id]) text("X", M + 2, 9, bold); for (const l of wrap(f.label, W - 20)) { text(l, M + 18); y -= 13; } y -= 3; continue; }
    if (f.type === "table") {
      const cols = f.columns ?? []; const cw = W / cols.length; const rows = (a[f.id] as string[][] | undefined) ?? [];
      need(20); text(f.label, M, 10, bold); y -= 16;
      need(18); cols.forEach((c, i) => text(c, M + i * cw + 3, 9, bold)); y -= 4;
      page.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.5 }); y -= 12;
      for (const r of rows.filter((r) => r.some((c) => c.trim()))) {
        const lines = r.map((c, i) => wrap(c, (cw - 6) * 1.1, 9).slice(0, 4) ?? [cols[i]]);
        const h = Math.max(...lines.map((l) => l.length)) * 11;
        need(h + 6); const top = y;
        lines.forEach((ls, i) => { y = top; for (const l of ls) { text(l, M + i * cw + 3, 9); y -= 11; } });
        y = top - h; page.drawLine({ start: { x: M, y: y + 6 }, end: { x: M + W, y: y + 6 }, thickness: 0.3, color: rgb(0.7, 0.7, 0.7) }); y -= 6;
      }
      y -= 8; continue;
    }
    if (f.type === "signature") {
      need(80); text(f.label, M, 10, bold); y -= 62;
      const b = sigs[f.id];
      if (b) { const img = await pdf.embedPng(await b.arrayBuffer()); page.drawImage(img, { x: M, y, width: 160, height: 55 }); }
      page.drawLine({ start: { x: M, y: y - 2 }, end: { x: M + 220, y: y - 2 }, thickness: 0.6 }); y -= 20; continue;
    }
    const v = String(a[f.id] ?? "");
    const lines = wrap(v || "-", W - 160);
    need(lines.length * 13 + 6);
    text(f.label, M, 10, bold);
    for (const l of lines) { text(l, M + 160); y -= 13; }
    y -= 5;
  }
  return new Blob([(await pdf.save()) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}

export function PdfForms({ jobId }: { jobId: string }) {
  const qc = useQueryClient();
  const { data: settings } = useSettings();
  const [open, setOpen] = useState<FormTemplate | null>(null);
  const { data: custom = [] } = useQuery({ queryKey: [keys.formTemplates], queryFn: async () => unwrap(await jobFormsRepo.templates()) });
  const { data: subs = [] } = useQuery({ queryKey: [keys.formSubmissions, jobId], queryFn: async () => unwrap(await jobFormsRepo.submissions(jobId)) });
  const { data: job } = useQuery({ queryKey: [keys.jobTitle, jobId], queryFn: async () => (await jobDetailRepo.titleNo(jobId)).data });
  const templates: FormTemplate[] = [...FORM_LIBRARY, ...custom.map((c) => ({ id: c.id, name: c.name, kind: c.kind, fields: c.layout as unknown as FormField[] }))];

  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Printable forms (PDF)</h3>
        <select aria-label="New form" className="h-9 rounded-md border bg-background px-2 text-sm" value="" onChange={(e) => setOpen(templates.find((t) => t.id === e.target.value) ?? null)}>
          <option value="">Fill a form…</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      {subs.length === 0 ? <p className="text-sm text-muted-foreground">No forms yet. Choose JSA/SWMS, Take 5 or a compliance certificate above.</p> : (
        <ul className="divide-y text-sm">
          {subs.map((s) => (
            <li key={s.id} className="flex items-center justify-between py-2">
              <span className="flex items-center gap-2"><FileText className="h-4 w-4" />{s.title} <span className="text-muted-foreground">{new Date(s.created_at).toLocaleDateString("en-AU")}</span></span>
              {s.pdf_path && <Button size="sm" variant="ghost" onClick={async () => window.open(await signedUrl(s.pdf_path!), "_blank")}><Download className="h-4 w-4" /> PDF</Button>}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <FillDialog template={open} onClose={() => setOpen(null)} onSave={async (a, sigs) => {
          const blob = await buildPdf(open, a, sigs, { name: settings?.name ?? "", abn: settings?.abn, jobTitle: `#${job?.job_no ?? ""} ${job?.title ?? ""}` });
          const path = await orgPath(`${jobId}/form-${Date.now()}.pdf`);
          const up = await storageRepo.upload(path, blob, { contentType: "application/pdf" });
          if (up.error) throw new Error(up.error.message);
          const r = await jobFormsRepo.submit({ job_id: jobId, template_id: open.id.length === 36 ? open.id : null, title: open.name, answers: a as never, pdf_path: path });
          if (r.error) throw new Error(r.error.message);
          qc.invalidateQueries({ queryKey: [keys.formSubmissions, jobId] });
          toast.success("Form saved as PDF on this job");
          setOpen(null);
          window.open(URL.createObjectURL(blob), "_blank");
        }} />
      )}
    </section>
  );
}

function FillDialog({ template, onClose, onSave }: { template: FormTemplate; onClose: () => void; onSave: (a: Answers, sigs: Record<string, Blob>) => Promise<void> }) {
  const [a, setA] = useState<Answers>(() => Object.fromEntries(template.fields.filter((f) => f.type === "table").map((f) => [f.id, Array.from({ length: f.rows ?? 4 }, () => (f.columns ?? []).map(() => ""))])));
  const [sigs, setSigs] = useState<Record<string, Blob>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: Answers[string]) => setA((p) => ({ ...p, [k]: v }));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{template.name}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {template.fields.map((f) => {
            if (f.type === "heading") return <h4 key={f.id} className="border-b pt-2 font-semibold">{f.label}</h4>;
            if (f.type === "check") return <label key={f.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!a[f.id]} onChange={(e) => set(f.id, e.target.checked)} />{f.label}</label>;
            if (f.type === "textarea") return <label key={f.id} className="block text-sm"><span className="font-medium">{f.label}</span><Textarea value={String(a[f.id] ?? "")} onChange={(e) => set(f.id, e.target.value)} /></label>;
            if (f.type === "signature") return <div key={f.id} className="text-sm"><div className="font-medium">{f.label} {sigs[f.id] && <span className="text-primary">✓ signed</span>}</div><SignaturePad onSave={(b) => setSigs((p) => ({ ...p, [f.id]: b }))} /></div>;
            if (f.type === "table") {
              const rows = (a[f.id] as string[][]) ?? [];
              return (
                <div key={f.id} className="text-sm">
                  <div className="font-medium">{f.label}</div>
                  <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${f.columns?.length ?? 1}, minmax(0,1fr))` }}>
                    {f.columns?.map((c) => <div key={c} className="text-xs text-muted-foreground">{c}</div>)}
                    {rows.map((r, ri) => r.map((cell, ci) => <Input key={`${ri}-${ci}`} className="h-8" value={cell} onChange={(e) => set(f.id, rows.map((rr, i) => i === ri ? rr.map((cc, j) => (j === ci ? e.target.value : cc)) : rr))} />))}
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => set(f.id, [...rows, (f.columns ?? []).map(() => "")])}>+ Row</Button>
                </div>
              );
            }
            return <label key={f.id} className="block text-sm"><span className="font-medium">{f.label}</span><Input type={f.type === "date" ? "date" : "text"} value={String(a[f.id] ?? "")} onChange={(e) => set(f.id, e.target.value)} /></label>;
          })}
          <Button className="w-full" disabled={busy} onClick={async () => {
            const missing = template.fields.filter((f) => f.required && (f.type === "signature" ? !sigs[f.id] : !a[f.id]));
            if (missing.length) { toast.error(`Please complete: ${missing.map((m) => m.label).join(", ")}`); return; }
            setBusy(true);
            try { await onSave(a, sigs); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
          }}>Save as PDF</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

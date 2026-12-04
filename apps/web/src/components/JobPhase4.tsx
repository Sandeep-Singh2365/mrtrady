import { keys } from "@/lib/queryKeys";
import { orgPath } from "@/lib/data";
import { TagPicker } from "@/components/Tags";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@/compat/router";
import { useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Navigation, Paperclip, Copy, Pencil } from "lucide-react";
import { attachmentsRepo, jobDetailRepo, materialsRepo, storageRepo } from "@/lib/repos/fieldWork";
import { saveOrQueue } from "@/lib/offline";
import { unwrap, useItems, signedUrl } from "@/lib/data";
import { AUTO_BADGES, BADGES } from "@/lib/badges";
import { money } from "@mrtrady/domain/money";
import { sendOnMyWay } from "@/lib/messaging.functions";
import { useServerFn } from "@/compat/server-fn";
import { Del, ShareLink } from "@/components/Kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type JobLite = { id: string; queue_id: string | null; badges: string[]; tags: string[]; category: string | null; track_token: string; client_id: string | null; site_id: string | null; title: string; description: string | null; job_no: number };

export function useMyPermissions(userId: string | undefined, isOffice: boolean) {
  return useQuery({
    queryKey: [keys.myPerms, userId],
    enabled: !!userId,
    queryFn: async () => {
      if (isOffice) return { see_pricing: true, finance: true, scheduling: true };
      const { data } = await jobDetailRepo.myPermissions(userId!);
      return data ?? { see_pricing: false, finance: false, scheduling: false };
    },
  });
}

/** Queue, badges, tags, on-my-way and duplicate controls shown at the top of a job. */
export function JobMeta({ job, isOffice, onChange }: { job: JobLite; isOffice: boolean; onChange: () => void }) {
  const navigate = useNavigate();
  const omw = useServerFn(sendOnMyWay);
  const [eta, setEta] = useState(20);
  const { data: queues = [] } = useQuery({ queryKey: [keys.queues], queryFn: async () => unwrap(await jobDetailRepo.queues()) });
  const set = async (patch: Partial<Pick<JobLite, "queue_id" | "badges" | "tags" | "category">>) => { const { error } = await jobDetailRepo.update(job.id, patch); if (error) toast.error(error.message); onChange(); };

  async function duplicate() {
    const r = await jobDetailRepo.insert({ client_id: job.client_id, site_id: job.site_id, title: `${job.title} (copy)`, description: job.description, badges: job.badges, tags: job.tags, category: job.category, status: "work_order" });
    if (r.error) { toast.error(r.error.message); return; }
    const mats = (await materialsRepo.copySource(job.id)).data ?? [];
    if (mats.length) await materialsRepo.insertMany(mats.map((m) => ({ ...m, job_id: r.data.id })));
    navigate({ to: "/jobs/$id", params: { id: r.data.id } });
  }
  async function onMyWay() {
    try {
      const r = await omw({ data: { jobId: job.id, eta } });
      toast.success(r.delivered ? "Client notified" : r.reason === "not_configured" ? "Saved — text will send once SMS is connected" : `Saved — ${r.reason}`);
      onChange();
    } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        {BADGES.map((b) => {
          const on = job.badges.includes(b);
          if (!isOffice && !on) return null;
          return <button key={b} disabled={!isOffice} onClick={() => set({ badges: on ? job.badges.filter((x) => x !== b) : [...job.badges, b] })} className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${on ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{b}</button>;
        })}
        {job.badges.filter((b) => AUTO_BADGES.includes(b)).map((b) => <span key={b} title="Added automatically" className="rounded-full border border-warning bg-warning/25 px-2.5 py-0.5 text-xs font-semibold">⚡ {b}</span>)}
      </div>
      {isOffice && (
        <div className="grid gap-2 sm:grid-cols-3">
          <select aria-label="Job queue" className="h-9 rounded-md border bg-background px-2 text-sm" value={job.queue_id ?? ""} onChange={(e) => set({ queue_id: e.target.value || null })}>
            <option value="">No queue</option>
            {queues.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
          </select>
          <Input placeholder="Category (e.g. Plumbing)" defaultValue={job.category ?? ""} onBlur={(e) => e.target.value !== (job.category ?? "") && set({ category: e.target.value || null })} />
          <TagPicker value={job.tags} onChange={(tags) => set({ tags })} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Input type="number" min={1} max={600} className="w-20" value={eta} onChange={(e) => setEta(Number(e.target.value) || 20)} aria-label="ETA minutes" />
        <span className="text-sm text-muted-foreground">min</span>
        <Button size="sm" onClick={onMyWay}><Navigation /> On my way</Button>
        <ShareLink path={`/track/${job.track_token}`} label="Tracking link" />
        {isOffice && <Button size="sm" variant="ghost" onClick={duplicate}><Copy /> Duplicate job</Button>}
      </div>
    </section>
  );
}

/** Materials used on a job; office can push them onto an invoice. */
export function JobMaterials({ jobId, seePricing }: { jobId: string; seePricing: boolean }) {
  const qc = useQueryClient();
  const { data: items = [] } = useItems();
  const key = ["materials", jobId];
  const { data = [] } = useQuery({ queryKey: key, queryFn: async () => unwrap(await materialsRepo.list(jobId)) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  async function add(itemId: string) {
    const i = items.find((x) => x.id === itemId);
    if (!i) return;
    const r = await saveOrQueue({ kind: "insert", table: "job_materials", values: { job_id: jobId, item_id: i.id, description: i.name, qty: 1, unit_price: Number(i.unit_price), cost_price: Number(i.cost_price) } });
    if (r === "queued") toast.info(`No signal — ${i.name} saved on this phone, will sync later`);
    else if (r !== "saved") toast.error(r);
    else refresh();
  }
  async function toInvoice() {
    const pending = data.filter((m) => !m.invoiced);
    if (!pending.length) return;
    const inv = (await materialsRepo.openInvoice(jobId)).data?.[0];
    if (!inv) { toast.error("Create an invoice for this job first"); return; }
    const { error } = await materialsRepo.addInvoiceLines(pending.map((m, i) => ({ invoice_id: inv.id, description: m.description, qty: m.qty, unit_price: m.unit_price, item_id: m.item_id, sort: 100 + i })));
    if (error) { toast.error(error.message); return; }
    await materialsRepo.markInvoiced(pending.map((m) => m.id));
    toast.success("Added to invoice"); refresh();
  }
  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Materials used</h3>
        {seePricing && <Button size="sm" variant="outline" onClick={toInvoice}>Add to invoice</Button>}
      </div>
      <select className="mt-3 h-9 w-full rounded-md border bg-background px-2 text-sm" value="" onChange={(e) => add(e.target.value)}>
        <option value="">Add material from price list…</option>
        {items.filter((i) => i.active).map((i) => <option key={i.id} value={i.id}>{i.name}{seePricing ? ` — ${money(i.unit_price)}` : ""}</option>)}
      </select>
      <table className="stack-table mt-3 w-full text-sm">
        <tbody className="divide-y">
          {data.map((m) => (
            <tr key={m.id}>
              <td className="py-1">{m.description}{m.invoiced && <span className="ml-2 text-xs text-muted-foreground">invoiced</span>}</td>
              <td className="w-20 py-1"><Input type="number" step="0.25" defaultValue={m.qty} disabled={m.invoiced} onBlur={async (e) => { await materialsRepo.setQty(m.id, Number(e.target.value)); refresh(); }} /></td>
              {seePricing && <td className="w-24 py-1 text-right">{money(Number(m.qty) * Number(m.unit_price))}</td>}
              <td className="w-8 text-right">{!m.invoiced && seePricing && <Del onClick={async () => { await materialsRepo.remove(m.id); refresh(); }} />}</td>
            </tr>
          ))}
          {data.length === 0 && <tr><td className="py-2 text-muted-foreground">None recorded.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

/** Documents attached to a job or client. */
export function Attachments({ jobId, clientId }: { jobId?: string; clientId?: string }) {
  const qc = useQueryClient();
  const key = ["attachments", jobId ?? clientId];
  const { data = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const rows = unwrap(await attachmentsRepo.list({ jobId, clientId }));
      return Promise.all(rows.map(async (r) => ({ ...r, url: await signedUrl(r.path) })));
    },
  });
  async function upload(file: File) {
    const path = await orgPath(`attachments/${jobId ?? clientId}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`);
    const up = await storageRepo.upload(path, file);
    if (up.error) { toast.error(up.error.message); return; }
    await attachmentsRepo.insert({ job_id: jobId ?? null, client_id: clientId ?? null, path, name: file.name });
    qc.invalidateQueries({ queryKey: key });
  }
  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Attachments</h3>
        <label className="flex cursor-pointer items-center gap-1.5 text-sm text-primary"><Paperclip className="h-4 w-4" /> Attach file<input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {data.map((a) => <li key={a.id} className="flex justify-between"><a className="text-primary hover:underline" href={a.url} target="_blank" rel="noreferrer">{a.name}</a><Del onClick={async () => { await attachmentsRepo.remove(a.id); qc.invalidateQueries({ queryKey: key }); }} /></li>)}
        {data.length === 0 && <li className="text-muted-foreground">No files.</li>}
      </ul>
    </section>
  );
}

/** Draw on a photo and save the marked-up copy as a new job photo. */
export function PhotoMarkup({ jobId, url, onSaved, onClose }: { jobId: string; url: string; onSaved: () => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [ready, setReady] = useState(false);
  function load(img: HTMLImageElement) {
    const c = canvas.current!;
    const scale = Math.min(1, 1000 / img.naturalWidth);
    c.width = img.naturalWidth * scale; c.height = img.naturalHeight * scale;
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    setReady(true);
  }
  const pos = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * canvas.current!.width, ((e.clientY - r.top) / r.height) * canvas.current!.height] as const; };
  async function save() {
    canvas.current!.toBlob(async (blob) => {
      if (!blob) return;
      const path = await orgPath(`${jobId}/markup-${Date.now()}.png`);
      const up = await storageRepo.upload(path, blob, { contentType: "image/png" });
      if (up.error) { toast.error(up.error.message); return; }
      await jobDetailRepo.addPhoto({ job_id: jobId, path, tag: "markup" });
      toast.success("Marked-up photo saved"); onSaved(); onClose();
    }, "image/png");
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/70 p-4">
      <div className="max-h-full max-w-3xl space-y-2 overflow-auto rounded-lg bg-card p-4">
        <div className="flex items-center gap-2"><Pencil className="h-4 w-4" /><b>Draw on photo</b><div className="flex-1" /><Button size="sm" disabled={!ready} onClick={save}>Save copy</Button><Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button></div>
        <img src={url} crossOrigin="anonymous" alt="" className="hidden" onLoad={(e) => load(e.currentTarget)} />
        <canvas
          ref={canvas}
          className="w-full touch-none rounded border"
          onPointerDown={(e) => { drawing.current = true; const ctx = canvas.current!.getContext("2d")!; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); }}
          onPointerMove={(e) => { if (!drawing.current) return; const ctx = canvas.current!.getContext("2d")!; ctx.strokeStyle = "#ef4444"; ctx.lineWidth = 5; ctx.lineCap = "round"; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); }}
          onPointerUp={() => { drawing.current = false; }}
        />
      </div>
    </div>
  );
}

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@/compat/router";
import { useServerFn } from "@/compat/server-fn";
import { CheckCircle2, Copy, MessageSquare, Navigation, Phone, Route as RouteIcon } from "lucide-react";
import { toast } from "@/lib/toast";
import { sendOnMyWay } from "@/lib/messaging.functions";
import { startCall } from "@/lib/calls.functions";
import { fieldPlusRepo } from "@/lib/repos/fieldPlus";
import { invalidateFor, keys } from "@/lib/queryKeys";
import { DEFAULT_SNIPPETS, fillSnippet } from "@/lib/snippets";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { SignaturePad } from "@/components/SignaturePad";

/** Copy text with a toast. */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  return (
    <button type="button" aria-label={label} title={label} className="inline-grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted"
      onClick={async () => { try { await navigator.clipboard.writeText(text); toast.success("Copied"); } catch { toast.error("Couldn't copy"); } }}>
      <Copy className="h-4 w-4" />
    </button>
  );
}

/** Directions link that opens Apple Maps on iPhone/iPad and Google Maps elsewhere. */
export function directionsUrl(address: string) {
  const q = encodeURIComponent(address);
  const apple = typeof navigator !== "undefined" && /iPhone|iPad|Macintosh/.test(navigator.userAgent) && "ontouchend" in document;
  return apple ? `maps://?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
}

/** Message snippets: business templates first, then the built-in ones. */
export function useSnippets() {
  const { data = [] } = useQuery({ queryKey: [keys.snippets], queryFn: fieldPlusRepo.snippets, staleTime: 300_000 });
  const own = data.map((t) => ({ key: t.key, name: t.name, body: t.body }));
  return [...own, ...DEFAULT_SNIPPETS.filter((d) => !own.some((o) => o.key === d.key))];
}

type FieldJob = {
  id: string; title: string; status: string; on_my_way_at?: string | null; signature_url?: string | null;
  clients?: { name: string | null; phone: string | null; email?: string | null } | null;
  client_sites?: { address: string | null } | null;
};

/** ServiceM8-style thumb bar at the top of a job: Directions, Call, Text, On my way, Complete. */
export function FieldBar({ job, techName, canInvoice, dueDays, onChange, completeOpen, onCompleteOpenChange, onSign, trackedMinutes = 0 }: { job: FieldJob; techName?: string | null | undefined; canInvoice: boolean; dueDays?: number | null | undefined; onChange: () => void; completeOpen?: boolean | undefined; onCompleteOpenChange?: ((open: boolean) => void) | undefined; onSign?: ((blob: Blob, name: string) => Promise<void>) | undefined; trackedMinutes?: number }) {
  const [step, setStep] = useState<"sign" | "finish">("sign");
  const [signer, setSigner] = useState("");
  const [addLabour, setAddLabour] = useState(true);
  const [followUp, setFollowUp] = useState(0);
  const omw = useServerFn(sendOnMyWay);
  const callFn = useServerFn(startCall);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const snippets = useSnippets();
  const [omwOpen, setOmwOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [doneOpenLocal, setDoneOpenLocal] = useState(false);
  // The job screen's big "Complete job" button opens the same "Create invoice now?" prompt.
  const doneOpen = completeOpen ?? doneOpenLocal;
  const setDoneOpen = (v: boolean) => { setDoneOpenLocal(v); onCompleteOpenChange?.(v); if (v) setStep(job.signature_url || !onSign ? "finish" : "sign"); };
  const needsSign = doneOpen && step === "sign" && !job.signature_url && !!onSign;
  const [busy, setBusy] = useState(false);
  const address = job.client_sites?.address ?? null;
  const phone = job.clients?.phone ?? null;
  const vars = { client: job.clients?.name, tech: techName, address, job: job.title };
  const finished = ["completed", "invoiced", "paid", "cancelled"].includes(job.status);

  async function sendOmw(eta: number) {
    setBusy(true);
    try {
      const r = await omw({ data: { jobId: job.id, eta } });
      toast.success(r.delivered ? "Client notified — live tracking on" : r.reason === "not_configured" ? "Saved — text will send once SMS is connected" : `Saved — ${r.reason}`);
      setOmwOpen(false); onChange();
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  /** Recorded two-way call when a phone provider is connected; otherwise the phone's own dialler. */
  async function call() {
    if (!phone) return;
    setBusy(true);
    try {
      const r = await callFn({ data: { jobId: job.id, phone } });
      if (r.ok) toast.success("Calling your phone now — answer to be connected (recorded)");
      else if (r.reason === "not_configured") window.location.href = `tel:${phone}`;
      else toast.error(r.reason);
    } catch { window.location.href = `tel:${phone}`; } finally { setBusy(false); }
  }
  async function complete(invoice: boolean) {
    setBusy(true);
    try {
      if (!invoice && addLabour && trackedMinutes > 0) { const h = await fieldPlusRepo.billTime(job.id); if (h) toast.success(`${h} hrs labour added to job services`); }
      const inv = await fieldPlusRepo.completeJob(job.id, invoice, dueDays ?? 14);
      if (followUp > 0) { try { await fieldPlusRepo.scheduleFollowUp(job.id, followUp); toast.success(`Next service booked in ${followUp} months`); } catch (e) { toast.error(e); } }
      invalidateFor(qc, "job", { id: job.id });
      setDoneOpen(false);
      if (inv) { invalidateFor(qc, "invoice", { id: inv, jobId: job.id }); toast.success("Job completed — draft invoice ready"); navigate({ to: "/invoices/$id", params: { id: inv } }); }
      else { toast.success("Job completed"); onChange(); }
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }

  const btn = "flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border bg-card px-1 text-xs font-medium hover:bg-accent disabled:opacity-40";
  return (
    <section aria-label="Quick actions" className="no-print grid grid-cols-5 gap-2">
      {address ? <a className={btn} href={directionsUrl(address)} target="_blank" rel="noreferrer"><RouteIcon className="h-5 w-5 text-primary" />Directions</a> : <button className={btn} disabled><RouteIcon className="h-5 w-5" />Directions</button>}
      <button className={btn} disabled={!phone || busy} onClick={call}><Phone className="h-5 w-5 text-primary" />Call</button>
      <button className={btn} disabled={!phone && !job.clients?.email} onClick={() => setSmsOpen(true)}><MessageSquare className="h-5 w-5 text-primary" />Message</button>
      <button className={btn} disabled={finished} onClick={() => setOmwOpen(true)}><Navigation className="h-5 w-5 text-primary" />On my way</button>
      <button className={btn} disabled={finished} onClick={() => setDoneOpen(true)}><CheckCircle2 className="h-5 w-5 text-primary" />Complete</button>

      <Modal open={omwOpen} onClose={() => setOmwOpen(false)} title="On my way — how long?">
        <div className="grid grid-cols-3 gap-2">
          {[10, 15, 20, 30, 45, 60].map((m) => <Button key={m} variant="outline" disabled={busy} onClick={() => sendOmw(m)}>{m} min</Button>)}
        </div>
        <p className="text-xs text-muted-foreground">The client gets a text with a live tracking link. Keep this screen open while you drive so the map updates.</p>
      </Modal>

      <Modal open={smsOpen} onClose={() => setSmsOpen(false)} title="Message the customer">
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {phone && <a className="flex h-11 items-center justify-center rounded-md border text-sm font-medium" href={`sms:${phone}`}>Text {phone}</a>}
            {job.clients?.email && <a className="flex h-11 items-center justify-center truncate rounded-md border px-2 text-sm font-medium" href={`mailto:${job.clients.email}?subject=${encodeURIComponent(job.title)}`}>Email {job.clients.email}</a>}
          </div>
          {phone && <p className="text-xs text-muted-foreground">Or tap a ready-made text:</p>}
          {phone && snippets.map((s) => (
            <a key={s.key} className="block rounded-md border p-3 text-sm hover:bg-accent" href={`sms:${phone}?&body=${encodeURIComponent(fillSnippet(s.body, vars))}`} onClick={() => fieldPlusRepo.logCall({ job_id: job.id, direction: "outbound", phone, notes: `Text: ${s.name}` }).catch(() => undefined)}>
              <div className="font-medium">{s.name}</div>
              <div className="text-muted-foreground">{fillSnippet(s.body, vars)}</div>
            </a>
          ))}
        </div>
      </Modal>

      <Modal open={doneOpen} onClose={() => setDoneOpen(false)} title={needsSign ? "Get customer signature?" : "Job completed! Create invoice now?"}>
        {needsSign ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Ask the customer to sign on screen to confirm the work is done.</p>
            <input aria-label="Customer name" placeholder="Customer name" className="block h-11 w-full rounded-md border bg-background px-3 text-base" value={signer} onChange={(e) => setSigner(e.target.value)} />
            <SignaturePad onSave={async (blob) => { setBusy(true); try { await onSign!(blob, signer); setStep("finish"); } finally { setBusy(false); } }} />
            <Button variant="ghost" className="w-full" onClick={() => setStep("finish")}>Skip signature</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Your timer stops. Invoicing puts tracked time (rounded to your billing increment) plus services onto a draft invoice.</p>
            {trackedMinutes > 0 && (
              <label className="flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={addLabour} onChange={(e) => setAddLabour(e.target.checked)} />Add {(Math.round(trackedMinutes / 6) / 10).toFixed(1)} hrs labour to job services (if not invoicing now)</label>
            )}
            <label className="flex min-h-11 items-center justify-between gap-3 rounded-md border px-3 text-sm">Book next service
              <select aria-label="Book next service" className="h-9 rounded-md border bg-background px-2" value={followUp} onChange={(e) => setFollowUp(Number(e.target.value))}>
                <option value={0}>No</option><option value={3}>In 3 months</option><option value={6}>In 6 months</option><option value={12}>In 12 months</option><option value={24}>In 24 months</option>
              </select>
            </label>
            <div className="grid gap-2">
              {canInvoice && <Button size="lg" disabled={busy} onClick={() => complete(true)}>Yes — complete & create invoice</Button>}
              <Button variant="outline" disabled={busy} onClick={() => complete(false)}>Just mark complete</Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}

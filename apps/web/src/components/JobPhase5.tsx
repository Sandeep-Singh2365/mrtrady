import { keys } from "@/lib/queryKeys";
import { orgPath } from "@/lib/data";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@/compat/server-fn";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { Mic, ShieldCheck, Square } from "lucide-react";
import { safetyRepo, storageRepo } from "@/lib/repos/fieldWork";
import { unwrap } from "@/lib/data";
import { TAKE5, safetyPassed } from "@/lib/phase5";
import { transcribeMemo } from "@/lib/voice.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad } from "@/components/SignaturePad";

const today = () => format(new Date(), "yyyy-MM-dd");

/** True when the current user has done today's safety check on this job. */
export async function hasSafetyToday(jobId: string) {
  const { data: u } = await safetyRepo.currentUser();
  const { count } = await safetyRepo.countToday(jobId, u.user?.id ?? "", today());
  return (count ?? 0) > 0;
}

export function SafetyCheck({ jobId }: { jobId: string }) {
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [controls, setControls] = useState("");
  const [kind, setKind] = useState("take5");
  const { data = [] } = useQuery({ queryKey: [keys.safety, jobId], queryFn: async () => unwrap(await safetyRepo.forJob(jobId)) as unknown as { id: string; kind: string; created_at: string; controls: string | null }[] });
  const hazard = answers["hazards"];
  async function save() {
    if (!safetyPassed(answers, controls)) { toast.error(hazard && !controls.trim() ? "Describe how hazards are controlled" : "All checks must be Yes before starting"); return; }
    const { error } = await safetyRepo.insert({ job_id: jobId, kind, answers, controls: controls || null });
    if (error) { toast.error(error.message); return; }
    toast.success("Safety check saved — you can check in"); setAnswers({}); setControls("");
    qc.invalidateQueries({ queryKey: [keys.safety, jobId] });
  }
  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" /> Safety check (required before check-in)</h3>
        <select className="h-8 rounded-md border bg-background px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}><option value="take5">Take 5</option><option value="jsa">JSA</option><option value="swms">SWMS</option></select></div>
      {TAKE5.map((t) => (
        <div key={t.id} className="flex items-center justify-between gap-3 text-sm">
          <span>{t.q}</span>
          <div className="flex gap-1">{[true, false].map((v) => <Button key={String(v)} size="sm" type="button" variant={answers[t.id] === v ? "default" : "outline"} onClick={() => setAnswers({ ...answers, [t.id]: v })}>{v ? "Yes" : "No"}</Button>)}</div>
        </div>
      ))}
      {hazard && <Textarea placeholder="Hazards and controls (e.g. dog locked away, ladder footed, area barricaded)" value={controls} onChange={(e) => setControls(e.target.value)} />}
      <Button onClick={save}>Save safety check</Button>
      <ul className="text-xs text-muted-foreground">{data.map((s) => <li key={s.id}>{s.kind.toUpperCase()} · {format(new Date(s.created_at), "d MMM h:mm a")}{s.controls ? ` · ${s.controls}` : ""}</li>)}</ul>
    </section>
  );
}

export function PreStartSignoff({ jobId, defaultTerms }: { jobId: string; defaultTerms?: string | null }) {
  const qc = useQueryClient();
  const [terms, setTerms] = useState(defaultTerms || "I approve the scope of work and the price quoted, and agree to the terms of trade. I confirm safe access to the work area.");
  const [name, setName] = useState("");
  const [kind, setKind] = useState("pre_start");
  const { data = [] } = useQuery({ queryKey: [keys.signoffs, jobId], queryFn: async () => unwrap(await safetyRepo.signoffs(jobId)) });
  async function save(blob: Blob) {
    if (!name.trim()) { toast.error("Client name required"); return; }
    const path = await orgPath(`${jobId}/signoff-${Date.now()}.png`);
    const up = await storageRepo.upload(path, blob);
    if (up.error) { toast.error(up.error.message); return; }
    await safetyRepo.addSignoff({ job_id: jobId, kind, terms, signer_name: name, signature_path: path });
    toast.success("Signed"); setName(""); qc.invalidateQueries({ queryKey: [keys.signoffs, jobId] });
  }
  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <h3 className="font-semibold">Client sign-off before work</h3>
      <select className="h-9 rounded-md border bg-background px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}><option value="pre_start">Approval to start</option><option value="waiver">Waiver</option><option value="variation">Variation approval</option></select>
      <Textarea rows={3} value={terms} onChange={(e) => setTerms(e.target.value)} />
      <Input placeholder="Client name" value={name} onChange={(e) => setName(e.target.value)} />
      <SignaturePad onSave={save} />
      <ul className="text-xs text-muted-foreground">{data.map((s) => <li key={s.id}>{s.kind.replace("_", " ")} — {s.signer_name}, {format(new Date(s.created_at), "d MMM h:mm a")}</li>)}</ul>
    </section>
  );
}

export function VoiceMemos({ jobId }: { jobId: string }) {
  const qc = useQueryClient();
  const transcribe = useServerFn(transcribeMemo);
  const rec = useRef<MediaRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data = [] } = useQuery({ queryKey: [keys.memos, jobId], queryFn: async () => unwrap(await safetyRepo.memos(jobId)) });
  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const r = new MediaRecorder(stream, { mimeType: mime });
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setBusy(true);
        const path = await orgPath(`${jobId}/memo-${Date.now()}.${mime === "audio/webm" ? "webm" : "mp4"}`);
        const up = await storageRepo.upload(path, new Blob(chunks, { type: mime }));
        if (up.error) { setBusy(false); { toast.error(up.error.message); return; } }
        const { data: m } = await safetyRepo.addMemo({ job_id: jobId, path });
        if (m) {
          const res = await transcribe({ data: { memoId: m.id } });
          if (!res.ok) toast.error(res.reason); else toast.success("Memo typed out");
        }
        setBusy(false); qc.invalidateQueries({ queryKey: [keys.memos, jobId] });
      };
      r.start(); rec.current = r; setRecording(true);
    } catch { toast.error("Microphone not available"); }
  }
  async function play(path: string) {
    const { data: u } = await storageRepo.signed(path, 600);
    if (u) new Audio(u.signedUrl).play();
  }
  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <h3 className="font-semibold">Voice memos</h3>
      {recording ? <Button variant="destructive" onClick={() => { rec.current?.stop(); setRecording(false); }}><Square /> Stop</Button>
        : <Button variant="outline" disabled={busy} onClick={start}><Mic /> {busy ? "Typing out…" : "Record memo"}</Button>}
      <ul className="space-y-2 text-sm">{data.map((m) => (
        <li key={m.id} className="rounded-md border p-2">
          <div className="flex justify-between text-xs text-muted-foreground"><span>{format(new Date(m.created_at), "d MMM h:mm a")}</span><button className="text-primary" onClick={() => play(m.path)}>Play</button></div>
          <p className="mt-1 whitespace-pre-wrap">{m.transcript || "No transcript yet."}</p>
        </li>
      ))}</ul>
    </section>
  );
}

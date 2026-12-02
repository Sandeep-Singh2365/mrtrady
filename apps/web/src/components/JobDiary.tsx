import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ClipboardList, FileText, Mic, MessageSquare, Package, Phone, Receipt, StickyNote, Clock, AtSign, Activity, PenLine, ShieldCheck, DollarSign, CloudSun } from "lucide-react";
import { toast } from "@/lib/toast";
import { fieldPlusRepo, type DiaryItem } from "@/lib/repos/fieldPlus";
import { keys } from "@/lib/queryKeys";
import { signedUrl, useStaff } from "@/lib/data";
import { saveOrQueue } from "@/lib/offline";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { JobSummary } from "@/components/JobSummary";
import { MicButton } from "@/components/MicButton";

const ICON: Record<string, typeof StickyNote> = { note: StickyNote, photo: Camera, voice: Mic, activity: Activity, time: Clock, material: Package, form: ClipboardList, message: MessageSquare, call: Phone, invoice: Receipt, quote: FileText, signature: PenLine, safety: ShieldCheck, payment: DollarSign, weather: CloudSun };
const FILTERS = ["all", "activity", "note", "photo", "time", "material", "form", "safety", "signature", "quote", "invoice", "payment", "message", "call"] as const;

function Thumb({ path }: { path: string }) {
  const { data } = useQuery({ queryKey: [keys.diary, "url", path], queryFn: () => signedUrl(path), staleTime: 50 * 60_000 });
  return data ? <a href={data} target="_blank" rel="noreferrer"><img src={data} alt="Job photo" loading="lazy" className="mt-1 h-28 w-28 rounded-md object-cover" /></a> : <div className="mt-1 h-28 w-28 animate-pulse rounded-md bg-muted" />;
}
function Audio({ path }: { path: string }) {
  const { data } = useQuery({ queryKey: [keys.diary, "url", path], queryFn: () => signedUrl(path), staleTime: 50 * 60_000 });
  return data ? <audio controls src={data} className="mt-1 w-full max-w-xs" /> : null;
}

/** One chronological feed of everything on a job — like ServiceM8's job diary — with a quick note box. */
export function JobDiary({ jobId, title = "", address, client }: { jobId: string; title?: string; address?: string | null; client?: string | null }) {
  const qc = useQueryClient();
  const key = [keys.diary, jobId];
  const { data = [], isLoading } = useQuery({ queryKey: key, queryFn: () => fieldPlusRepo.diary(jobId) });
  const { data: staff = [] } = useStaff();
  const draftKey = `mt-note-draft-${jobId}`;
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const [showMention, setShowMention] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  useEffect(() => { setBody(localStorage.getItem(draftKey) ?? ""); }, [draftKey]);
  useEffect(() => { body ? localStorage.setItem(draftKey, body) : localStorage.removeItem(draftKey); }, [body, draftKey]);
  const name = (id: string | null) => staff.find((s) => s.id === id)?.full_name ?? "";

  async function post() {
    if (!body.trim()) return;
    const r = await saveOrQueue({ kind: "insert", table: "job_notes", values: { id: crypto.randomUUID(), job_id: jobId, body: body.trim(), mentions } });
    if (r === "queued") toast.info("No signal — note saved on this phone, will sync later");
    else if (r !== "saved") { toast.error(r); return; }
    setBody(""); setMentions([]); qc.invalidateQueries({ queryKey: key });
  }
  const shown = filter === "all" ? data : data.filter((d) => d.kind === filter);

  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Job diary</h3>
        <JobSummary jobId={jobId} title={title} address={address ?? null} client={client ?? null} diary={data} onUseAsNote={(t) => setBody(t)} /></div>
      <div className="space-y-2">
        <Textarea aria-label="Add a note" placeholder="Add a note… (saved as you type)" value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={post} disabled={!body.trim()}>Post note</Button>
          <MicButton onText={(t) => setBody((b) => (b ? `${b} ${t}` : t))} />
          <Button size="sm" variant="ghost" onClick={() => setShowMention((s) => !s)}><AtSign /> Mention{mentions.length ? ` (${mentions.length})` : ""}</Button>
        </div>
        {showMention && <div className="flex flex-wrap gap-1">{staff.map((s) => {
          const on = mentions.includes(s.id);
          return <button key={s.id} type="button" onClick={() => setMentions(on ? mentions.filter((m) => m !== s.id) : [...mentions, s.id])} className={`rounded-full border px-2 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : ""}`}>@{s.full_name}</button>;
        })}</div>}
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1">{FILTERS.map((f) => <button key={f} onClick={() => setFilter(f)} className={`shrink-0 rounded-full border px-3 py-1 text-xs capitalize ${filter === f ? "border-primary bg-primary text-primary-foreground" : ""}`}>{f === "all" ? "Everything" : f}</button>)}</div>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : shown.length === 0 ? <p className="text-sm text-muted-foreground">Nothing here yet.</p> : (
        <ol className="space-y-3">
          {shown.map((d: DiaryItem) => {
            const Icon = ICON[d.kind] ?? Activity;
            return (
              <li key={`${d.kind}-${d.ref_id}-${d.at}-${d.title}`} className="flex gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted"><Icon className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="flex flex-wrap items-baseline gap-x-2"><b>{d.title}</b><span className="text-xs text-muted-foreground">{new Date(d.at).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })}{d.user_id && name(d.user_id) ? ` · ${name(d.user_id)}` : ""}</span></div>
                  {d.body && <p className="whitespace-pre-wrap break-words text-muted-foreground">{d.body}</p>}
                  {d.kind === "photo" && d.path && <Thumb path={d.path} />}
                  {d.kind === "voice" && d.path && <Audio path={d.path} />}
                  {d.kind === "call" && d.path && <a className="text-xs text-primary underline" href={d.path} target="_blank" rel="noreferrer">Play recording</a>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}


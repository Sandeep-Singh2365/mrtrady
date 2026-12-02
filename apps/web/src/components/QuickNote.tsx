import { useState } from "react";
import { saveOrQueue } from "@/lib/offline";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MicButton } from "@/components/MicButton";

export type NoteVisibility = "internal" | "customer";

/** One-tap note with an Internal (staff only) / Customer (shown to the client) switch. */
export function QuickNote({ jobId, authorId, onSaved }: { jobId: string; authorId: string; onSaved: () => void }) {
  const [body, setBody] = useState("");
  const [vis, setVis] = useState<NoteVisibility>("internal");
  async function save() {
    if (!body.trim()) return;
    const r = await saveOrQueue({ kind: "insert", table: "job_notes", values: { job_id: jobId, body: body.trim(), author_id: authorId, visibility: vis } });
    if (r !== "saved" && r !== "queued") { toast.error(r); return; }
    toast[r === "queued" ? "info" : "success"](r === "queued" ? "No signal — note saved on this phone" : "Note added");
    setBody(""); onSaved();
  }
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Who can see this note" className="inline-flex overflow-hidden rounded-md border text-xs font-semibold">
        {(["internal", "customer"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={vis === v} onClick={() => setVis(v)} className={`min-h-9 px-3 ${vis === v ? "bg-primary text-primary-foreground" : "bg-background"}`}>{v === "internal" ? "Internal (staff only)" : "Customer can see"}</button>
        ))}
      </div>
      <Textarea aria-label="Note" placeholder={vis === "internal" ? "Note for the team…" : "Note for the customer…"} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="flex items-center gap-2">
        <Button type="button" onClick={save} disabled={!body.trim()}>+ Add note</Button>
        <MicButton label="Speak note" onText={(t) => setBody((x) => (x ? `${x} ${t}` : t))} />
      </div>
    </div>
  );
}

export function NoteBadge({ visibility }: { visibility?: string | null }) {
  return visibility === "customer"
    ? <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">Customer</span>
    : <span className="rounded bg-muted-foreground/15 px-1.5 py-0.5 text-[10px] font-semibold">Internal</span>;
}

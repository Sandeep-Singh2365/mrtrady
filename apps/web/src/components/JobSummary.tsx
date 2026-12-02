import { useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "@/lib/toast";
import { ai } from "@/lib/ai";
import { summaryRepo, type DiaryItem } from "@/lib/repos/fieldPlus";
import type { Summary } from "@/lib/summary";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/FieldBar";

/** On-device job summary + suggested next steps (no paid AI; works offline once loaded). */
export function JobSummary({ jobId, title, address, client, diary, onUseAsNote }: { jobId: string; title: string; address?: string | null; client?: string | null; diary: DiaryItem[]; onUseAsNote: (text: string) => void }) {
  const [s, setS] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const [materials, certs] = await Promise.all([summaryRepo.materials(jobId), summaryRepo.certificates(jobId)]);
      const minutes = diary.filter((d) => d.kind === "time").reduce((t, d) => t + Number((d.meta as { minutes?: number }).minutes ?? 0), 0);
      setS(await ai().summarise({
        title, address: address ?? null, client: client ?? null, minutes,
        materials: materials.map((m) => ({ description: m.description, qty: Number(m.qty) })),
        notes: diary.filter((d) => d.kind === "note" || d.kind === "voice").map((d) => d.body ?? "").filter(Boolean).reverse(),
        forms: certs.map((c) => { const d = (c.data ?? {}) as { form?: string; answers?: Record<string, unknown> }; return { kind: d.form ?? c.kind, ...(d.answers ? { answers: d.answers } : {}) }; }),
        photos: diary.filter((d) => d.kind === "photo").length,
        chemicals: diary.filter((d) => d.kind === "form" && d.title.startsWith("Chemical: ")).map((d) => d.title.slice(10)),
      }));
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-2">
      <Button size="sm" variant="outline" onClick={run} disabled={busy}><Sparkles /> {busy ? "Writing…" : "Write job summary"}</Button>
      {s && (
        <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
          <div className="flex items-start justify-between gap-2"><p>{s.text}</p><CopyButton text={s.text} label="Copy summary" /></div>
          <div><b>Suggested next steps</b><ul className="ml-4 list-disc">{s.nextSteps.map((n) => <li key={n}>{n}</li>)}</ul></div>
          <Button size="sm" onClick={() => onUseAsNote(`${s.text}\n\nNext steps:\n- ${s.nextSteps.join("\n- ")}`)}>Put in note box</Button>
          <p className="text-[11px] text-muted-foreground">Written on this device from your notes, time, materials and forms. Check it before sending.</p>
        </div>
      )}
    </div>
  );
}

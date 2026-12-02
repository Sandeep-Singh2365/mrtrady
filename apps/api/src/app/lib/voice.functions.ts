import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Transcribe a job voice memo (stored in job-files) with the configured speech-to-text model and save the text. */
export const transcribeMemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { memoId: string }) => i)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: memo, error } = await supabase.from("voice_memos").select("id, path, job_id").eq("id", data.memoId).single();
    if (error || !memo) throw new Error("Memo not found");
    const { data: file } = await supabase.storage.from("job-files").download(memo.path);
    if (!file) throw new Error("Audio not found");
    // Ported: any OpenAI-compatible speech-to-text endpoint (was Lovable's AI gateway). Works with
    //   - a self-hosted open-source Whisper server (e.g. faster-whisper / speaches): AI_BASE_URL=http://whisper:8000/v1, no key
    //   - Groq, OpenAI, etc.: AI_BASE_URL + AI_API_KEY
    const base = process.env["AI_BASE_URL"];
    if (!base) return { ok: false as const, reason: "AI not available" };
    const fmt = memo.path.endsWith(".mp4") ? "mp4" : memo.path.endsWith(".ogg") ? "ogg" : "webm";
    const form = new FormData();
    form.append("file", new Blob([await file.arrayBuffer()], { type: `audio/${fmt}` }), `memo.${fmt}`);
    form.append("model", process.env["AI_TRANSCRIBE_MODEL"] ?? "whisper-1");
    form.append("language", "en");
    form.append("prompt", "A tradesperson's job voice note (Australian English).");
    const r = await fetch(`${base.replace(/\/$/, "")}/audio/transcriptions`, {
      method: "POST",
      headers: process.env["AI_API_KEY"] ? { Authorization: `Bearer ${process.env["AI_API_KEY"]}` } : {},
      body: form,
    });
    if (!r.ok) {
      const t = await r.text();
      console.error(`Transcription failed [${r.status}]: ${t}`);
      return { ok: false as const, reason: r.status === 429 ? "Too many requests, try again shortly" : r.status === 402 ? "AI credits used up" : "Transcription failed" };
    }
    const j = (await r.json()) as { text?: string };
    const text: string = j.text?.trim() ?? "";
    await supabase.from("voice_memos").update({ transcript: text }).eq("id", memo.id);
    return { ok: true as const, text };
  });

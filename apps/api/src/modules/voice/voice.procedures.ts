import { ai } from "../../ai/ai.service";
import { AI_ERROR_TEXT, AiError } from "../../ai/types";
import { procedure } from "../../rpc/procedure";

/** Transcribe a job voice memo (stored in job-files) with the configured speech-to-text provider and save the text. */
export const transcribeMemo = procedure({ access: "user", input: (i: { memoId: string }) => i }, async ({ data, context }) => {
    const { db } = context;
    const { data: memo, error } = await db.from("voice_memos").select("id, path, job_id").eq("id", data.memoId).single();
    if (error || !memo) throw new Error("Memo not found");
    const { data: file } = await db.storage.from("job-files").download(memo.path);
    if (!file) throw new Error("Audio not found");
    // Provider, model and key come from AI_TRANSCRIBE_* (or AI_BASE_URL / AI_API_KEY): see src/ai/config.ts.
    if (!ai.enabled("transcribe")) return { ok: false as const, reason: "AI not available" };
    const fmt = memo.path.endsWith(".mp4") ? "mp4" : memo.path.endsWith(".ogg") ? "ogg" : "webm";
    let text: string;
    try {
      const audio = new Blob([await file.arrayBuffer()], { type: `audio/${fmt}` });
      ({ text } = await ai.transcribe(audio, { fileName: `memo.${fmt}`, language: "en", prompt: "A tradesperson's job voice note (Australian English)." }));
    } catch (e) {
      const code = e instanceof AiError ? e.code : "provider_error";
      return { ok: false as const, reason: code === "provider_error" || code === "bad_output" ? "Transcription failed" : AI_ERROR_TEXT[code] };
    }
    await db.from("voice_memos").update({ transcript: text }).eq("id", memo.id);
    return { ok: true as const, text };
  });

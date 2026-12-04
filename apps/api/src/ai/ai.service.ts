import type { z } from "zod";
import { currentCtx } from "../common/request-context";
import { limit, RateLimitError, RULES } from "../common/rate-limit";
import { requestDb } from "../data-access/request-db";
import { capabilityConfig } from "./config";
import { openAiCompatible } from "./providers/openai-compatible";
import { AiError, type AiUsage, type Capability, type ExtractRequest, type SpeechToText, type StructuredExtractor } from "./types";

type Provider = SpeechToText & StructuredExtractor;
type Resolved = { provider: Provider; name: string };

let override: ((cap: Capability) => Resolved | null) | null = null;
/** Tests only: answer every capability with a fake provider (or null for "not configured"). */
export function setAiProviderForTests(fn: ((cap: Capability) => Resolved | null) | null) { override = fn; }

function resolve(cap: Capability): Resolved | null {
  if (override) return override(cap);
  const c = capabilityConfig(cap);
  if (c.provider === "disabled") return null;
  return { provider: openAiCompatible(c), name: `${c.provider}:${new URL(c.baseUrl).host}` };
}

/** Writes one row to ai_usage as the signed-in user (row-level security fills org_id). Never fails the AI call. */
async function record(cap: Capability, providerName: string, started: number, usage: AiUsage | null, error: AiError | null) {
  try {
    if (!currentCtx()?.claims?.sub) return;
    const { error: e } = await requestDb().from("ai_usage").insert({
      capability: cap,
      provider: providerName,
      model: usage?.model ?? null,
      ok: !error,
      error_code: error?.code ?? null,
      duration_ms: Date.now() - started,
      input_tokens: usage?.inputTokens ?? null,
      output_tokens: usage?.outputTokens ?? null,
    });
    if (e) console.error("ai_usage insert failed:", e.message);
  } catch (e) { console.error("ai_usage insert failed:", e); }
}

async function run<T extends { usage: AiUsage }>(cap: Capability, work: (p: Provider) => Promise<T>): Promise<T> {
  const r = resolve(cap);
  if (!r) throw new AiError("not_configured", "AI not available");
  try { await limit([RULES.aiUser, currentCtx()?.claims?.sub]); }
  catch (e) { if (e instanceof RateLimitError) throw new AiError("rate_limited", e.message); throw e; }
  const started = Date.now();
  try {
    const out = await work(r.provider);
    await record(cap, r.name, started, out.usage, null);
    return out;
  } catch (e) {
    const err = e instanceof AiError ? e : new AiError("provider_error", String((e as Error)?.message ?? e));
    await record(cap, r.name, started, null, err);
    throw err;
  }
}

/** The one door to server-side AI. Callers never import a provider. */
export const ai = {
  enabled: (cap: Capability) => resolve(cap) !== null,
  transcribe: (audio: Blob, opts: { fileName: string; language?: string; prompt?: string }) =>
    run("transcribe", (p) => p.transcribe(audio, opts)),
  extract: <S extends z.ZodType>(req: ExtractRequest<S>) => run("extract", (p) => p.extract(req)),
};

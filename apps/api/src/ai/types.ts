/**
 * Switchable AI layer: what the app asks for (capabilities), not who answers it (providers).
 *
 * - Business code calls `ai.transcribe(...)` / `ai.extract(...)` (ai.service.ts) and never a vendor SDK.
 * - Each capability is configured on its own (config.ts), so speech can run on a self-hosted Whisper server while
 *   photo/email extraction uses a cheap pay-per-use model, and either can later move to our own model.
 * - Work that runs well on the phone (live dictation, OCR, summaries) stays on the device: apps/web/src/lib/ai.ts.
 */
import type { z } from "zod";

export type Capability = "transcribe" | "extract";

export type AiUsage = { inputTokens?: number; outputTokens?: number; model: string };

export interface SpeechToText {
  transcribe(audio: Blob, opts: { fileName: string; language?: string; prompt?: string }): Promise<{ text: string; usage: AiUsage }>;
}

/** One photo or document page, as bytes (the provider decides how to send it). */
export type AiImage = { bytes: ArrayBuffer; mimeType: string };

export type ExtractRequest<S extends z.ZodType> = {
  /** Instructions. Untrusted text (emails, customer notes) goes in `text`, never here. */
  instructions: string;
  text?: string;
  images?: AiImage[];
  /** The answer must match this schema; it is sent to the model and checked again on return. */
  schema: S;
  schemaName: string;
};

export interface StructuredExtractor {
  extract<S extends z.ZodType>(req: ExtractRequest<S>): Promise<{ value: z.infer<S>; usage: AiUsage }>;
}

export type AiErrorCode = "not_configured" | "rate_limited" | "quota_exceeded" | "bad_output" | "provider_error";

export class AiError extends Error {
  constructor(readonly code: AiErrorCode, message: string) {
    super(message);
    this.name = "AiError";
  }
}

/** What a user sees for each failure (no provider details leak to the browser). */
export const AI_ERROR_TEXT: Record<AiErrorCode, string> = {
  not_configured: "AI not available",
  rate_limited: "Too many requests, try again shortly",
  quota_exceeded: "AI credits used up",
  bad_output: "The AI answer could not be read, please try again",
  provider_error: "AI request failed",
};

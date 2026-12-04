import type { Capability } from "./types";

/**
 * Which provider answers each capability, read from environment variables (Vercel project settings / .env):
 *
 *   AI_<CAP>_PROVIDER   openai-compatible | disabled   (default: openai-compatible when a base URL is set)
 *   AI_<CAP>_BASE_URL   e.g. https://api.groq.com/openai/v1, http://whisper:8000/v1, http://ollama:11434/v1
 *   AI_<CAP>_API_KEY    empty for self-hosted servers without a key
 *   AI_<CAP>_MODEL      the provider's model name
 *
 * <CAP> is TRANSCRIBE or EXTRACT. TRANSCRIBE falls back to the original AI_BASE_URL / AI_API_KEY (model default
 * whisper-1), so existing set-ups keep working. EXTRACT has no model default: it stays
 * off until AI_EXTRACT_MODEL is set, because a speech server behind AI_BASE_URL cannot answer chat requests.
 */
export type ProviderKind = "openai-compatible" | "disabled";

export type CapabilityConfig =
  | { provider: "disabled" }
  | { provider: "openai-compatible"; baseUrl: string; apiKey?: string; model: string; timeoutMs: number };

type Env = Record<string, string | undefined>;

const DEFAULT_MODEL: Record<Capability, string | undefined> = { transcribe: "whisper-1", extract: undefined };
const DEFAULT_TIMEOUT_MS: Record<Capability, number> = { transcribe: 120_000, extract: 90_000 };

export function capabilityConfig(cap: Capability, env: Env = process.env): CapabilityConfig {
  const key = cap.toUpperCase();
  const own = (name: string) => env[`AI_${key}_${name}`]?.trim() || undefined;
  const legacy = (name: string) => (cap === "transcribe" ? env[`AI_${name}`]?.trim() || undefined : undefined);

  const baseUrl = own("BASE_URL") ?? legacy("BASE_URL");
  const provider = (own("PROVIDER") ?? (baseUrl ? "openai-compatible" : "disabled")) as ProviderKind;
  if (provider === "disabled" || !baseUrl) return { provider: "disabled" };
  if (provider !== "openai-compatible") throw new Error(`AI_${key}_PROVIDER: unknown provider "${provider}"`);

  const model = own("MODEL") ?? DEFAULT_MODEL[cap];
  if (!model) return { provider: "disabled" };
  const timeout = Number(own("TIMEOUT_MS"));
  return {
    provider,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    apiKey: own("API_KEY") ?? legacy("API_KEY"),
    model,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS[cap],
  };
}

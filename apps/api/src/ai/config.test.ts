import { test } from "node:test";
import assert from "node:assert/strict";
import { capabilityConfig } from "./config";

test("nothing set: every capability is off", () => {
  assert.deepEqual(capabilityConfig("transcribe", {}), { provider: "disabled" });
  assert.deepEqual(capabilityConfig("extract", {}), { provider: "disabled" });
});

test("transcribe keeps the original AI_BASE_URL / AI_API_KEY / AI_TRANSCRIBE_MODEL settings", () => {
  const c = capabilityConfig("transcribe", { AI_BASE_URL: "http://whisper:8000/v1/", AI_API_KEY: "k", AI_TRANSCRIBE_MODEL: "large-v3" });
  assert.deepEqual(c, { provider: "openai-compatible", baseUrl: "http://whisper:8000/v1", apiKey: "k", model: "large-v3", timeoutMs: 120_000 });
  assert.equal((capabilityConfig("transcribe", { AI_BASE_URL: "http://w/v1" }) as { model: string }).model, "whisper-1");
});

test("extract never borrows the speech server and needs its own model", () => {
  assert.deepEqual(capabilityConfig("extract", { AI_BASE_URL: "http://whisper:8000/v1", AI_API_KEY: "k" }), { provider: "disabled" });
  assert.deepEqual(capabilityConfig("extract", { AI_EXTRACT_BASE_URL: "https://api.groq.com/openai/v1" }), { provider: "disabled" });
  const c = capabilityConfig("extract", { AI_EXTRACT_BASE_URL: "https://api.groq.com/openai/v1", AI_EXTRACT_MODEL: "m", AI_EXTRACT_API_KEY: "g", AI_EXTRACT_TIMEOUT_MS: "5000" });
  assert.deepEqual(c, { provider: "openai-compatible", baseUrl: "https://api.groq.com/openai/v1", apiKey: "g", model: "m", timeoutMs: 5000 });
});

test("a capability can be switched off explicitly, and unknown providers are refused", () => {
  assert.deepEqual(capabilityConfig("transcribe", { AI_BASE_URL: "http://w/v1", AI_TRANSCRIBE_PROVIDER: "disabled" }), { provider: "disabled" });
  assert.throws(() => capabilityConfig("extract", { AI_EXTRACT_BASE_URL: "http://x", AI_EXTRACT_MODEL: "m", AI_EXTRACT_PROVIDER: "magic" }), /unknown provider/);
});

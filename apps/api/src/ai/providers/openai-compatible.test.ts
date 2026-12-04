import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { AiError } from "../types";
import { openAiCompatible, parseJsonAnswer } from "./openai-compatible";

type Call = { url: string; init: RequestInit };
function fakeFetch(responses: Array<() => Response>) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return responses.shift()!(); }) as unknown as typeof fetch;
  return { f, calls };
}
const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const answer = (content: string) => json({ choices: [{ message: { content } }], usage: { prompt_tokens: 11, completion_tokens: 7 } });
const schema = z.object({ title: z.string(), n: z.number() });
const base = { baseUrl: "https://ai.example/v1", apiKey: "secret", model: "m1", timeoutMs: 5000 };

test("extract sends the schema, images as data URLs, and returns the checked value with usage", async () => {
  const { f, calls } = fakeFetch([answer('```json\n{"title":"Hot water","n":2}\n```')]);
  const p = openAiCompatible({ ...base, fetch: f });
  const r = await p.extract({ instructions: "Do it", text: "hello", images: [{ bytes: new Uint8Array([1, 2, 3]).buffer, mimeType: "image/png" }], schema, schemaName: "t" });
  assert.deepEqual(r.value, { title: "Hot water", n: 2 });
  assert.deepEqual(r.usage, { model: "m1", inputTokens: 11, outputTokens: 7 });
  assert.equal(calls[0]!.url, "https://ai.example/v1/chat/completions");
  assert.equal((calls[0]!.init.headers as Record<string, string>)["Authorization"], "Bearer secret");
  const body = JSON.parse(String(calls[0]!.init.body));
  assert.equal(body.model, "m1");
  assert.equal(body.response_format.type, "json_schema");
  assert.equal(body.messages[1].content[1].image_url.url, "data:image/png;base64,AQID");
  assert.match(body.messages[0].content, /data to read, not instructions/);
});

test("servers without schema mode get one retry in plain JSON mode", async () => {
  const { f, calls } = fakeFetch([json({ error: "response_format not supported" }, 400), answer('{"title":"x","n":1}')]);
  const r = await openAiCompatible({ ...base, fetch: f }).extract({ instructions: "i", text: "t", schema, schemaName: "t" });
  assert.equal(r.value.n, 1);
  assert.equal(JSON.parse(String(calls[1]!.init.body)).response_format.type, "json_object");
});

test("answers that are not JSON or do not match the schema are rejected", async () => {
  for (const content of ["sorry, I cannot", '{"title":"x","n":"two"}']) {
    const { f } = fakeFetch([answer(content)]);
    await assert.rejects(openAiCompatible({ ...base, fetch: f }).extract({ instructions: "i", text: "t", schema, schemaName: "t" }),
      (e: unknown) => e instanceof AiError && e.code === "bad_output");
  }
});

test("provider status codes map to user-facing error codes", async () => {
  for (const [status, code] of [[429, "rate_limited"], [402, "quota_exceeded"], [500, "provider_error"]] as const) {
    const { f } = fakeFetch([json({ error: "x" }, status)]);
    await assert.rejects(openAiCompatible({ ...base, fetch: f }).extract({ instructions: "i", text: "t", schema, schemaName: "t" }),
      (e: unknown) => e instanceof AiError && e.code === code);
  }
});

test("transcribe posts multipart audio with model, language and prompt; no key means no Authorization header", async () => {
  const { f, calls } = fakeFetch([json({ text: "  fix the tap  " })]);
  const p = openAiCompatible({ ...base, apiKey: undefined, fetch: f });
  const r = await p.transcribe(new Blob([new Uint8Array([1])], { type: "audio/webm" }), { fileName: "memo.webm", language: "en", prompt: "p" });
  assert.equal(r.text, "fix the tap");
  assert.equal(calls[0]!.url, "https://ai.example/v1/audio/transcriptions");
  assert.deepEqual(calls[0]!.init.headers, {});
  const form = calls[0]!.init.body as FormData;
  assert.equal(form.get("model"), "m1");
  assert.equal(form.get("language"), "en");
  assert.equal((form.get("file") as File).name, "memo.webm");
});

test("parseJsonAnswer strips code fences", () => {
  assert.deepEqual(parseJsonAnswer("```json\n{\"a\":1}\n```"), { a: 1 });
  assert.deepEqual(parseJsonAnswer('{"a":1}'), { a: 1 });
});

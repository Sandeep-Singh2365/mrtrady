// AI adapter seam. Option A (default): everything runs on the device — no paid AI service.
// Option B (later): a self-hosted model can implement the same interface and be registered here.
import { jobSummary, type Summary, type SummaryInput } from "@/lib/summary";

export interface AiAdapter {
  name: string;
  summarise(input: SummaryInput): Promise<Summary>;
  ocr(image: Blob): Promise<string>;
}

export const onDevice: AiAdapter = {
  name: "on-device",
  summarise: async (input) => jobSummary(input),
  ocr: async (image) => {
    const { createWorker } = await import("tesseract.js");
    const w = await createWorker("eng");
    try { const r = await w.recognize(image); return r.data.text; } finally { await w.terminate(); }
  },
};

const registry: Record<string, AiAdapter> = { "on-device": onDevice };
export function registerAi(a: AiAdapter) { registry[a.name] = a; }
export const ai = (name = "on-device"): AiAdapter => registry[name] ?? onDevice;

/** Pull useful values out of OCR text: money totals, ABN, serial numbers, meter readings. */
export function extractFields(text: string) {
  const amounts = [...text.matchAll(/\$?\s?(\d{1,3}(?:,\d{3})*\.\d{2})/g)].map((m) => Number(m[1]!.replace(/,/g, "")));
  const abn = text.match(/\b(\d{2}\s?\d{3}\s?\d{3}\s?\d{3})\b/)?.[1]?.replace(/\s/g, "") ?? null;
  const serial = text.match(/(?:S\/?N|Serial(?: No\.?)?)[:\s#]*([A-Z0-9-]{4,})/i)?.[1] ?? null;
  const reading = text.match(/(?:reading|kWh|kPa|m3)[:\s]*([\d.]+)/i)?.[1] ?? null;
  return { total: amounts.length ? Math.max(...amounts) : null, abn, serial, reading: reading ? Number(reading) : null };
}

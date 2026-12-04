/**
 * Shapes of the drafts the AI layer produces. The model must answer in the *Answer* shape (checked on the server);
 * the server then builds the *Draft* the browser gets, adding what only the database knows (catalog ids and prices,
 * the matching client). A person always reviews a draft before anything is saved.
 */
import { z } from "zod";

// ---- Photos -> quote ----
export const quoteAnswer = z.object({
  title: z.string().describe("Short quote title, e.g. 'Replace hot water system'"),
  summary: z.string().describe("Two or three sentences describing the visible work and condition"),
  lines: z.array(z.object({
    description: z.string(),
    quantity: z.number().positive(),
    catalog_item: z.string().nullable().describe("Exact name of a catalog item this line uses, or null"),
  })).max(30),
  questions: z.array(z.string()).max(10).describe("What the tradesperson should check or ask before sending the quote"),
});
export type QuoteAnswer = z.infer<typeof quoteAnswer>;

export type QuoteDraftLine = { description: string; quantity: number; itemId: string | null; unitPrice: number | null };
export type QuoteDraft = { title: string; summary: string; lines: QuoteDraftLine[]; questions: string[] };

/** Catalog entries offered to the model by name only; prices never come from the model. */
export type CatalogEntry = { id: string; name: string; unit_price: number | null };

export function quoteDraftFrom(answer: QuoteAnswer, catalog: CatalogEntry[]): QuoteDraft {
  const byName = new Map(catalog.map((c) => [c.name.trim().toLowerCase(), c]));
  return {
    title: answer.title.trim(),
    summary: answer.summary.trim(),
    questions: answer.questions.map((q) => q.trim()).filter(Boolean),
    lines: answer.lines.map((l) => {
      const hit = l.catalog_item ? byName.get(l.catalog_item.trim().toLowerCase()) : undefined;
      return { description: l.description.trim(), quantity: l.quantity, itemId: hit?.id ?? null, unitPrice: hit?.unit_price ?? null };
    }),
  };
}

// ---- Email -> job ----
export const jobEmailAnswer = z.object({
  is_job_request: z.boolean().describe("False for newsletters, invoices, spam or anything that is not a request for work"),
  client: z.object({
    name: z.string().nullable(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    company: z.string().nullable(),
  }),
  site_address: z.string().nullable(),
  title: z.string().describe("Short job title"),
  description: z.string().describe("What the customer needs, in plain words"),
  urgency: z.enum(["emergency", "soon", "flexible", "unknown"]),
  preferred_times: z.array(z.string()).max(5).describe("Times or dates the customer mentioned, as written"),
});
export type JobEmailAnswer = z.infer<typeof jobEmailAnswer>;
export type JobDraft = JobEmailAnswer & { matchedClientId: string | null };

/** An email address pulled out of "Name <a@b.com>" style text, lower-cased; null when there is none. */
export const normaliseEmail = (e: string | null | undefined) => {
  const m = e?.trim().toLowerCase().match(/[^\s<>"]+@[^\s<>"]+\.[a-z]{2,}/);
  return m ? m[0] : null;
};
/** Same rule as the clients.phone_digits column: the last 9 digits (0412…, +61 412…, 61412… all match). */
export const phoneDigits = (p: string | null | undefined) => {
  const d = (p ?? "").replace(/\D/g, "");
  return d.length >= 9 ? d.slice(-9) : null;
};

import { z } from "zod";
import {
  jobEmailAnswer, normaliseEmail, phoneDigits, quoteAnswer, quoteDraftFrom,
  type CatalogEntry, type JobDraft, type QuoteDraft,
} from "@mrtrady/domain/aiDrafts";
import { ai } from "../../ai/ai.service";
import { AI_ERROR_TEXT, AiError, type AiImage } from "../../ai/types";
import { procedure } from "../../rpc/procedure";

/**
 * AI drafts for office work: job photos -> quote draft, customer email -> job draft.
 * Both only *suggest*: nothing is saved here; the person reviews the draft and saves it through the normal screens.
 * Uses the "extract" capability (AI_EXTRACT_*), a pay-per-use or self-hosted vision/text model.
 */
type Result<T> = { ok: true; draft: T } | { ok: false; reason: string };

const failed = (e: unknown): { ok: false; reason: string } => {
  if (e instanceof AiError) return { ok: false, reason: AI_ERROR_TEXT[e.code] };
  throw e;
};

const IMAGE_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const quoteInput = z.object({
  /** Photos already uploaded to the job-files bucket; reading them as the caller is the permission check. */
  paths: z.array(z.string().min(3).max(500)).min(1).max(6),
  note: z.string().trim().max(2000).optional(),
});

export const quoteFromPhotos = procedure(
  { access: "user", input: (d: { paths: string[]; note?: string | undefined }) => quoteInput.parse(d) },
  async ({ data, context }): Promise<Result<QuoteDraft>> => {
    if (!ai.enabled("extract")) return { ok: false, reason: AI_ERROR_TEXT.not_configured };
    const { db } = context;
    const images: AiImage[] = [];
    for (const path of data.paths) {
      const { data: file } = await db.storage.from("job-files").download(path);
      if (!file) return { ok: false, reason: "A photo could not be opened" };
      const ext = path.split(".").pop()?.toLowerCase() ?? "";
      const mimeType = IMAGE_TYPES[ext] ?? (Object.values(IMAGE_TYPES).includes(file.type) ? file.type : null);
      if (!mimeType) return { ok: false, reason: "Use JPEG, PNG or WebP photos" };
      if (file.size > MAX_IMAGE_BYTES) return { ok: false, reason: "A photo is larger than 10 MB" };
      images.push({ bytes: await file.arrayBuffer(), mimeType });
    }
    const { data: items } = await db.from("items").select("id, name, unit_price").eq("active", true)
      .order("is_favourite", { ascending: false }).order("name").limit(300);
    const catalog: CatalogEntry[] = (items ?? []).map((i) => ({ id: i.id, name: i.name, unit_price: i.unit_price }));
    try {
      const { value } = await ai.extract({
        schemaName: "quote_draft",
        schema: quoteAnswer,
        instructions:
          "You help an Australian tradesperson draft a quote from site photos. Describe only work the photos support; " +
          "do not invent prices. When a line is clearly one of the catalog items below, put its exact name in " +
          "catalog_item, otherwise null. List anything that must be checked on site in questions.\n\nCatalog items:\n" +
          (catalog.length ? catalog.map((c) => `- ${c.name}`).join("\n") : "(none)"),
        text: data.note ? `Tradesperson's note: ${data.note}` : "Draft the quote from these photos.",
        images,
      });
      return { ok: true, draft: quoteDraftFrom(value, catalog) };
    } catch (e) { return failed(e); }
  },
);

const emailInput = z.object({
  from: z.string().trim().max(500),
  subject: z.string().trim().max(500),
  body: z.string().max(100_000),
});

export const jobFromEmail = procedure(
  { access: "user", input: (d: { from: string; subject: string; body: string }) => emailInput.parse(d) },
  async ({ data, context }): Promise<Result<JobDraft>> => {
    if (!ai.enabled("extract")) return { ok: false, reason: AI_ERROR_TEXT.not_configured };
    let answer;
    try {
      ({ value: answer } = await ai.extract({
        schemaName: "job_from_email",
        schema: jobEmailAnswer,
        instructions:
          "Read a customer email sent to an Australian trade business and pull out a job request. Use null for " +
          "anything the email does not say. Do not guess addresses or phone numbers.",
        // The email is untrusted: it is only ever read as data and the result is a draft a person reviews.
        text: `From: ${data.from}\nSubject: ${data.subject}\n\n${data.body.slice(0, 20_000)}`,
      }));
    } catch (e) { return failed(e); }

    // Match an existing client: sender address first, then the email/phone the model found.
    const { db } = context;
    let matchedClientId: string | null = null;
    // ilike = exact but case-insensitive; LIKE wildcards (% and _, common in addresses) are escaped.
    for (const email of [normaliseEmail(data.from), normaliseEmail(answer.client.email)]) {
      if (matchedClientId || !email) continue;
      const { data: hit } = await db.from("clients").select("id").ilike("email", email.replace(/[\\%_]/g, "\\$&")).eq("archived", false).limit(1);
      matchedClientId = hit?.[0]?.id ?? null;
    }
    const digits = phoneDigits(answer.client.phone);
    if (!matchedClientId && digits) {
      const { data: hit } = await db.from("clients").select("id").eq("phone_digits", digits).eq("archived", false).limit(1);
      matchedClientId = hit?.[0]?.id ?? null;
    }
    return { ok: true, draft: { ...answer, matchedClientId } };
  },
);

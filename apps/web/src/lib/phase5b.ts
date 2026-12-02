/* Rules for the Phase 5 finish: NPS, callbacks, tags, bulk messaging, membership billing. */
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Net Promoter Score from 1–5 star ratings: 5 = promoter, 4 = passive, 1–3 = detractor. Range -100..100. */
export function nps(ratings: number[]) {
  const n = ratings.length;
  if (!n) return { score: 0, promoters: 0, passives: 0, detractors: 0, count: 0 };
  const promoters = ratings.filter((r) => r >= 5).length;
  const passives = ratings.filter((r) => r === 4).length;
  const detractors = n - promoters - passives;
  return { score: Math.round(((promoters - detractors) / n) * 100), promoters, passives, detractors, count: n };
}

/** Callback rate: % of completed original jobs that needed a return visit. */
export function callbackRate(jobs: { id: string; callback_of: string | null; status: string }[]) {
  const originals = jobs.filter((j) => !j.callback_of && ["completed", "invoiced", "paid"].includes(j.status));
  if (!originals.length) return 0;
  const withCallback = new Set(jobs.filter((j) => j.callback_of).map((j) => j.callback_of));
  return round1((originals.filter((j) => withCallback.has(j.id)).length / originals.length) * 100);
}

/** Is a job still within warranty on a given day? */
export const inWarranty = (warrantyUntil: string | null, today = new Date()) =>
  !!warrantyUntil && new Date(`${warrantyUntil}T23:59:59`) >= today;

/** Clean a list of tags: trimmed, no blanks, no case-insensitive duplicates. */
export function normalizeTags(tags: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags.map((x) => x.trim()).filter(Boolean)) {
    if (!seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
  }
  return out;
}
export const hasTag = (tags: string[] | null | undefined, tag: string | undefined) =>
  !tag || (tags ?? []).some((t) => t.toLowerCase() === tag.toLowerCase());

/** Who a bulk message can go to: one address per client, skipping clients without that contact. */
export function bulkRecipients(clients: { id: string; email: string | null; phone: string | null }[], channel: "email" | "sms") {
  const seen = new Set<string>();
  return clients.filter((c) => {
    const to = channel === "sms" ? c.phone : c.email;
    if (!to || seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  }).map((c) => ({ client_id: c.id, to: (channel === "sms" ? c.phone : c.email)! }));
}

/** Stripe recurring price for a membership, in cents. */
export function membershipBilling(price: number | string, interval: string) {
  const amount = Math.round(Number(price) * 100);
  if (!(amount > 0)) throw new Error("Membership needs a price above zero");
  return { unit_amount: amount, interval: interval === "year" ? "year" : "month" } as const;
}

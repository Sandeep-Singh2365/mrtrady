// Online booking arrival windows (pure, tested). Mirrors capacity check in SQL book_request().
export type Window = { label: string; start: string; end: string };
export type Slot = { date: string; label: string; start: string; left: number };

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Bookable windows for the next `days` days. Skips weekends (industry default), past windows today, and full windows. */
export function bookableSlots(windows: Window[], counts: { day: string; win: string; n: number }[], capacity: number, now: Date, days = 14, leadMinutes = 120): Slot[] {
  const out: Slot[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    const date = ymd(d);
    for (const w of windows) {
      const [h, m] = w.start.split(":").map(Number);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h ?? 0, m ?? 0);
      if (start.getTime() - now.getTime() < leadMinutes * 60_000) continue;
      const used = counts.find((c) => c.day === date && c.win === w.label)?.n ?? 0;
      const left = Math.max(1, capacity) - used;
      if (left > 0) out.push({ date, label: w.label, start: start.toISOString(), left });
    }
  }
  return out;
}

/** Who an invoice is addressed to: the bill-to account when set, else the client. */
export function billTo(client: { id: string; billing_client_id?: string | null }) {
  return client.billing_client_id && client.billing_client_id !== client.id ? client.billing_client_id : client.id;
}

export const PHOTO_TAGS = ["Before", "After", "Issue", "Completed", "Other"] as const;
export type PhotoTag = (typeof PHOTO_TAGS)[number];
export const normaliseTag = (t: string | null | undefined): PhotoTag => PHOTO_TAGS.find((x) => x.toLowerCase() === (t ?? "").toLowerCase()) ?? "Other";

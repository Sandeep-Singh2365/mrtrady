const round2 = (n: number) => Math.round(n * 100) / 100;

/* ---------- Progress claims with retention ---------- */
/** Claim for a period: gross value to date, retention held, and amount due this claim. */
export function progressClaim(opts: { stages: { value: number | string; pct_complete: number | string }[]; variationsApproved: number; retentionPct: number | string; previouslyClaimed: number; contractValue: number | string }) {
  const work = opts.stages.reduce((s, st) => s + Number(st.value || 0) * Math.min(Math.max(Number(st.pct_complete || 0), 0), 100) / 100, 0);
  const gross = round2(work + opts.variationsApproved);
  const retentionCap = round2(((Number(opts.contractValue) + opts.variationsApproved) * Number(opts.retentionPct || 0)) / 100);
  const retention = round2(Math.min((gross * Number(opts.retentionPct || 0)) / 100, retentionCap));
  const thisClaim = round2(gross - retention - opts.previouslyClaimed);
  return { gross, retention, thisClaim };
}

/* ---------- Award pay rules (simplified Australian trade award) ---------- */
export type ShiftInput = { start: Date; hours: number; travelHours?: number };
export type PayRules = { baseRate: number; apprentice?: boolean; apprenticePct?: number; dailyOrdinary?: number; ot1Hours?: number; nightLoading?: number; travelRate?: number };
/** Weekdays: first 7.6h ordinary, next 2h at 1.5x, rest 2x. Saturday: first 2h 1.5x then 2x. Sunday: 2x. Shifts starting 6pm+ get night loading. */
export function awardPay(shift: ShiftInput, r: PayRules) {
  const rate = r.apprentice ? round2(r.baseRate * (r.apprenticePct ?? 60) / 100) : r.baseRate;
  const ordCap = r.dailyOrdinary ?? 7.6, ot1Cap = r.ot1Hours ?? 2;
  const day = shift.start.getDay();
  let ordinary = 0, ot15 = 0, ot2 = 0;
  if (day === 0) ot2 = shift.hours;
  else if (day === 6) { ot15 = Math.min(shift.hours, 2); ot2 = shift.hours - ot15; }
  else { ordinary = Math.min(shift.hours, ordCap); ot15 = Math.min(Math.max(shift.hours - ordCap, 0), ot1Cap); ot2 = Math.max(shift.hours - ordCap - ot1Cap, 0); }
  const night = shift.start.getHours() >= 18 ? (r.nightLoading ?? 15) / 100 : 0;
  const travel = round2((shift.travelHours ?? 0) * (r.travelRate ?? rate));
  const gross = round2(ordinary * rate * (1 + night) + ot15 * rate * 1.5 + ot2 * rate * 2 + travel);
  return { rate, ordinary: round2(ordinary), ot15: round2(ot15), ot2: round2(ot2), travel, gross };
}

/* ---------- ABA bank file ---------- */
const pad = (s: string | number, n: number, right = false, ch = " ") => { const v = String(s).slice(0, n); return right ? v.padStart(n, ch) : v.padEnd(n, ch); };
const cents = (n: number) => String(Math.round(n * 100));
const bsbFmt = (b: string) => { const d = b.replace(/\D/g, ""); return `${d.slice(0, 3)}-${d.slice(3, 6)}`; };
export type AbaPayee = { bsb: string; account: string; name: string; amount: number; reference: string };
/** Australian Bankers Association direct-entry file (120-char lines, CRLF). */
export function abaFile(opts: { bank: string; userName: string; userId: string; description: string; date: Date; fromBsb: string; fromAccount: string; fromName: string; payees: AbaPayee[] }) {
  const dd = opts.date; const date = `${pad(dd.getDate(), 2, true, "0")}${pad(dd.getMonth() + 1, 2, true, "0")}${pad(dd.getFullYear() % 100, 2, true, "0")}`;
  const lines = [`0${pad("", 17)}01${pad(opts.bank, 3)}${pad("", 7)}${pad(opts.userName, 26)}${pad(opts.userId, 6, true, "0")}${pad(opts.description, 12)}${date}${pad("", 40)}`];
  let total = 0;
  for (const p of opts.payees) {
    total += Math.round(p.amount * 100);
    lines.push(`1${bsbFmt(p.bsb)}${pad(p.account.replace(/\s/g, ""), 9, true)} 50${pad(cents(p.amount), 10, true, "0")}${pad(p.name, 32)}${pad(p.reference, 18)}${bsbFmt(opts.fromBsb)}${pad(opts.fromAccount, 9, true)}${pad(opts.fromName, 16)}${pad("0", 8, true, "0")}`);
  }
  const t = String(total).padStart(10, "0");
  lines.push(`7999-999${pad("", 12)}${t}${t}${pad("0", 10, true, "0")}${pad("", 24)}${pad(opts.payees.length, 6, true, "0")}${pad("", 40)}`);
  return lines.join("\r\n") + "\r\n";
}

/* ---------- Wholesaler price files ---------- */
export type PriceRow = { code: string; name: string; cost: number };
const COLS: Record<string, string[]> = {
  code: ["code", "item code", "product code", "sku", "part number", "part no", "item number"],
  name: ["description", "name", "product description", "item description"],
  cost: ["cost", "trade price", "nett price", "net price", "price", "unit price", "your price"],
};
function splitCsv(line: string) { const out: string[] = []; let cur = "", q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((s) => s.trim()); }
/** Parse Reece / Tradelink / Middy's / L&H / Rexel / Bunnings Trade style CSV by header names. */
export function parsePriceFile(csv: string): PriceRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const head = splitCsv(lines[0]!).map((h) => h.toLowerCase());
  const idx = (k: string) => head.findIndex((h) => COLS[k]!.includes(h));
  const [ic, iname, icost] = [idx("code"), idx("name"), idx("cost")];
  if (ic < 0 || icost < 0) throw new Error("Price file needs a code column and a price column");
  return lines.slice(1).map(splitCsv).map((c) => ({ code: c[ic]!, name: iname >= 0 ? c[iname]! : c[ic]!, cost: Number((c[icost] ?? "").replace(/[$,]/g, "")) })).filter((r) => r.code && Number.isFinite(r.cost));
}
export const sellFromCost = (cost: number, markupPct: number) => round2(cost * (1 + markupPct / 100));

/* ---------- Automatic badge rules ---------- */
export function autoBadges(j: { clientTags?: string[]; overdueDays?: number; quoteSentHoursAgo?: number | null; quoteViewed?: boolean; hazards?: string | null }) {
  const b: string[] = [];
  if (j.clientTags?.some((t) => t.toLowerCase() === "vip")) b.push("VIP Client");
  if ((j.overdueDays ?? 0) >= 30) b.push("Overdue 30+ days");
  if (j.quoteSentHoursAgo != null && j.quoteSentHoursAgo >= 48 && !j.quoteViewed) b.push("Quote unopened 48h");
  if (j.hazards && j.hazards.trim()) b.push("Hazard on site");
  return b;
}

/* ---------- Memberships ---------- */
export const memberPrice = (price: number, discountPct: number) => round2(price * (1 - Math.min(Math.max(discountPct, 0), 100) / 100));

/* ---------- Geofence ---------- */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, toR = (x: number) => (x * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const ARRIVAL_RADIUS_M = 150;

/* ---------- Safety ---------- */
export const TAKE5 = [
  { id: "stop", q: "Have you stopped and looked around the work area?" },
  { id: "hazards", q: "Are there any hazards (heights, electrical, asbestos, dogs, confined space)?", hazard: true },
  { id: "ppe", q: "Do you have the right PPE for this job?" },
  { id: "isolate", q: "Is power / water / gas isolated where needed?" },
  { id: "safe", q: "Is it safe to start work?" },
] as const;
/** Safe to check in when every non-hazard answer is yes, and any hazard has written controls. */
export function safetyPassed(answers: Record<string, boolean | undefined>, controls: string) {
  for (const item of TAKE5) {
    const a = answers[item.id];
    if (a === undefined) return false;
    if ("hazard" in item) { if (a && !controls.trim()) return false; }
    else if (!a) return false;
  }
  return true;
}

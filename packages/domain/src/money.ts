export type Line = { qty: number | string; unit_price: number | string };

const round2 = (n: number) => Math.round(n * 100) / 100;
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function calcTotals(lines: Line[], taxRate: number | string, discount: number | string = 0) {
  const subtotal = round2(
    lines.reduce((s, l) => s + Number(l.qty || 0) * Number(l.unit_price || 0), 0),
  );
  const disc = round2(Math.min(Math.max(Number(discount || 0), 0), subtotal));
  const tax = round2(((subtotal - disc) * Number(taxRate || 0)) / 100);
  return { subtotal, discount: disc, tax, total: round2(subtotal - disc + tax) };
}

export type QuoteLine = Line & { option_name?: string | null; optional?: boolean; selected?: boolean };

/** Distinct Good/Better/Best option names on a quote, in order. */
export function quoteOptions(lines: QuoteLine[]) {
  return [...new Set(lines.map((l) => l.option_name).filter((x): x is string => !!x))];
}

/** Lines that count toward a quote's total for the chosen option. Shared lines always count; optional add-ons only when selected. */
export function quoteActiveLines<T extends QuoteLine>(lines: T[], chosen: string | null | undefined): T[] {
  const opts = quoteOptions(lines);
  const pick = chosen && opts.includes(chosen) ? chosen : opts[0];
  return lines.filter((l) => (!l.option_name || l.option_name === pick) && (!l.optional || l.selected !== false));
}

/** Deposit due on acceptance, from a percentage of the total. */
export function depositAmount(total: number, pct: number | string) {
  const p = Math.min(Math.max(Number(pct || 0), 0), 100);
  return round2((total * p) / 100);
}

export function money(n: number | string | null | undefined) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(
    Number(n || 0),
  );
}

export const JOB_STATUSES = [
  "quote",
  "work_order",
  "in_progress",
  "completed",
  "invoiced",
  "paid",
  "cancelled",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const STATUS_LABEL: Record<JobStatus, string> = {
  quote: "Quote",
  work_order: "Work Order",
  in_progress: "In Progress",
  completed: "Completed",
  invoiced: "Invoiced",
  paid: "Paid",
  cancelled: "Cancelled",
};

/** Allowed forward moves in the job pipeline. */
const NEXT: Record<JobStatus, JobStatus[]> = {
  quote: ["work_order", "cancelled"],
  work_order: ["in_progress", "cancelled"],
  in_progress: ["completed", "work_order"],
  completed: ["invoiced", "in_progress"],
  invoiced: ["paid"],
  paid: [],
  cancelled: ["quote"],
};

export function nextStatuses(s: JobStatus): JobStatus[] {
  return NEXT[s];
}
export function canMove(from: JobStatus, to: JobStatus) {
  return NEXT[from].includes(to);
}

export type DiscountMode = "amount" | "percent";

/** Discount in dollars from a $ or % entry; never negative and never more than the subtotal. */
export function discountFrom(subtotal: number, mode: DiscountMode | string | null | undefined, value: number | string | null | undefined) {
  const v = Math.max(Number(value || 0), 0);
  const raw = mode === "percent" ? (subtotal * Math.min(v, 100)) / 100 : v;
  return round2(Math.min(raw, Math.max(subtotal, 0)));
}

/** Full job price summary: GST is charged after the discount; deposit/prepaid reduces the balance (never below 0). */
export function pricingSummary(lines: Line[], taxRate: number | string, mode: DiscountMode | string | null | undefined, value: number | string | null | undefined, deposit: number | string | null | undefined = 0) {
  const sub = calcTotals(lines, taxRate, 0).subtotal;
  const t = calcTotals(lines, taxRate, discountFrom(sub, mode, value));
  const dep = round2(Math.max(Number(deposit || 0), 0));
  return { ...t, deposit: dep, balance: round2(Math.max(t.total - dep, 0)) };
}

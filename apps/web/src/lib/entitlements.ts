// Which features a business has, and what a group of businesses costs. All values come from the database plans.

export type FeatureRow = { key: string; name: string; routes: string[] };
export type Override = { feature_key: string; enabled: boolean; expires_at?: string | null };

/** Override wins (unless expired), then complimentary accounts get everything, then the plan's checklist. */
export function resolveFeature(key: string, planFeatures: Iterable<string>, overrides: Override[] = [], comped = false, now = new Date()) {
  const o = overrides.find((x) => x.feature_key === key && (!x.expires_at || new Date(x.expires_at) > now));
  if (o) return o.enabled;
  if (comped) return true;
  return new Set(planFeatures).has(key);
}

/** The feature that owns a page, if any. Matches the page and its sub-pages. */
export function featureForPath(path: string, features: FeatureRow[]): string | null {
  for (const f of features) for (const r of f.routes) if (path === r || path.startsWith(`${r}/`) || path.startsWith(`${r}.`)) return f.key;
  return null;
}

export type PricePlan = { id: string; monthly_price: number; yearly_price: number; extra_seat_price: number; multi_business_discount_pct: number; included_businesses?: number; extra_business_price?: number };

/**
 * Each business has its own plan (Xero-style). The most expensive business pays full price; every other business
 * gets the owner's best multi-business discount. Returns the total per period.
 */
export function groupPrice(businesses: { plan: PricePlan; extraSeats?: number }[], interval: "month" | "year") {
  if (!businesses.length) return 0;
  const priceOf = (b: { plan: PricePlan; extraSeats?: number }) =>
    (interval === "year" ? b.plan.yearly_price : b.plan.monthly_price) + Math.max(0, b.extraSeats ?? 0) * b.plan.extra_seat_price * (interval === "year" ? 10 : 1);
  const sorted = [...businesses].sort((a, b) => priceOf(b) - priceOf(a));
  const discount = Math.max(...businesses.map((b) => b.plan.multi_business_discount_pct ?? 0));
  const total = sorted.reduce((s, b, i) => s + priceOf(b) * (i === 0 ? 1 : 1 - Math.min(100, Math.max(0, discount)) / 100), 0);
  return Math.round(total * 100) / 100;
}

/** Plans listed from cheapest; used for "Available on X and above". */
export function cheapestPlanWith(key: string, plans: { id: string; name: string; monthly_price: number; active?: boolean }[], planFeatures: { plan_id: string; feature_key: string }[]) {
  const ok = new Set(planFeatures.filter((p) => p.feature_key === key).map((p) => p.plan_id));
  return [...plans].filter((p) => p.active !== false && ok.has(p.id)).sort((a, b) => a.monthly_price - b.monthly_price)[0] ?? null;
}

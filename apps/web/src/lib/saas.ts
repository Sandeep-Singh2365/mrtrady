// Subscription rules for the Mr Trady platform. Mirrors the database's org_writable() check.

export type Plan = { id: string; name: string; monthly_price: number; yearly_price: number; included_seats: number; extra_seat_price: number };
export type Sub = {
  status: "trialing" | "active" | "past_due" | "canceled" | string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  extra_seats: number;
  billing_interval: "month" | "year" | string;
};

export const GRACE_DAYS = 7;
export const TRIAL_DAYS = 14;

/** Price per billing period in dollars, including extra seats and a % coupon. */
export function subscriptionPrice(plan: Plan, interval: "month" | "year", extraSeats = 0, percentOff = 0) {
  const base = interval === "year" ? plan.yearly_price : plan.monthly_price;
  const seats = Math.max(0, extraSeats) * plan.extra_seat_price * (interval === "year" ? 10 : 1);
  const total = (base + seats) * (1 - Math.min(100, Math.max(0, percentOff)) / 100);
  return Math.round(total * 100) / 100;
}

export function seatLimit(plan: Plan | null | undefined, extraSeats: number, comped = false) {
  if (comped) return 9999;
  return (plan?.included_seats ?? 1) + Math.max(0, extraSeats);
}

export type Access = { writable: boolean; state: "comped" | "active" | "trial" | "grace" | "read_only" | "suspended"; daysLeft: number | null };

/** Can the business still add and change records? */
export function accessState(sub: Sub | null | undefined, opts: { comped?: boolean | undefined; suspended?: boolean | undefined; now?: Date | undefined } = {}): Access {
  const now = opts.now ?? new Date();
  const days = (iso: string | null, add = 0) => (iso ? Math.ceil((new Date(iso).getTime() + add * 864e5 - now.getTime()) / 864e5) : null);
  if (opts.suspended) return { writable: false, state: "suspended", daysLeft: null };
  if (opts.comped) return { writable: true, state: "comped", daysLeft: null };
  if (!sub) return { writable: false, state: "read_only", daysLeft: null };
  if (sub.status === "active") return { writable: true, state: "active", daysLeft: null };
  if (sub.status === "trialing") {
    const d = days(sub.trial_ends_at);
    return d !== null && d > 0 ? { writable: true, state: "trial", daysLeft: d } : { writable: false, state: "read_only", daysLeft: 0 };
  }
  if (sub.status === "past_due") {
    const d = days(sub.current_period_end ?? now.toISOString(), GRACE_DAYS);
    return d !== null && d > 0 ? { writable: true, state: "grace", daysLeft: d } : { writable: false, state: "read_only", daysLeft: 0 };
  }
  return { writable: false, state: "read_only", daysLeft: null };
}

/** Who may do what inside one business. */
export type Role = "owner" | "admin" | "office" | "staff";
export const can = {
  manageBilling: (r: Role | null) => r === "owner",
  manageStaff: (r: Role | null) => r === "owner" || r === "admin",
  inviteRole: (r: Role | null, target: Role) =>
    target === "owner" ? false : target === "admin" ? r === "owner" || r === "admin" : r === "owner" || r === "admin" || r === "office",
  officeData: (r: Role | null) => r === "owner" || r === "admin" || r === "office",
};

/** Monthly recurring revenue across businesses (yearly plans divided by 12). */
export function mrr(rows: { plan_id: string | null; sub_status: string | null; billing_interval: string | null; extra_seats: number; comped: boolean; is_demo?: boolean }[], plans: Plan[]) {
  let total = 0;
  for (const r of rows) {
    if (r.comped || r.is_demo || r.sub_status !== "active") continue;
    const p = plans.find((x) => x.id === r.plan_id);
    if (!p) continue;
    const interval = r.billing_interval === "year" ? "year" : "month";
    const price = subscriptionPrice(p, interval, r.extra_seats);
    total += interval === "year" ? price / 12 : price;
  }
  return Math.round(total * 100) / 100;
}

/** Map a payment-provider subscription (status + price IDs like "pro_monthly") onto our subscription row. */
export function paddleToSub(status: string, items: { id: string; qty: number }[]) {
  const st = status === "active" || status === "trialing" ? "active" : status === "past_due" ? "past_due" : status === "paused" || status === "canceled" ? "canceled" : status;
  const plan = items.find((i) => /^(starter|pro|business)_(monthly|yearly)$/.test(i.id));
  const extra = items.find((i) => /^extra_user_(monthly|yearly)$/.test(i.id));
  return {
    status: st,
    planId: plan ? plan.id.split("_")[0]! : null,
    interval: plan?.id.endsWith("yearly") ? ("year" as const) : ("month" as const),
    extraSeats: extra?.qty ?? 0,
  };
}

/** Storage path for a business file: always inside that business's folder. */
export function orgFilePath(orgId: string, path: string) {
  const clean = path.replace(/^\/+/, "");
  return clean.startsWith(`${orgId}/`) ? clean : `${orgId}/${clean}`;
}

/** Division branding wins over business branding, field by field. */
export function resolveBranding<T extends Record<string, unknown>>(business: T, division: Partial<T> | null | undefined): T {
  if (!division) return business;
  const out = { ...business };
  for (const k of Object.keys(division) as (keyof T)[]) {
    const v = division[k];
    if (v !== null && v !== undefined && v !== "") out[k] = v as T[keyof T];
  }
  return out;
}


/**
 * Which businesses a Paddle subscription may be bound to. The checkout's customData is set in the browser,
 * so only businesses where the paying user is an active owner/admin are accepted (one org or an umbrella list).
 */
export function billableOrgs(customData: { orgId?: unknown; orgIds?: unknown; userId?: unknown } | null | undefined, memberships: { org_id: string; user_id: string; role: string; active: boolean; support?: boolean }[]) {
  const userId = typeof customData?.userId === "string" ? customData.userId : null;
  if (!userId) return [];
  const asked = [customData?.orgId, ...(Array.isArray(customData?.orgIds) ? customData.orgIds : [])].filter((x): x is string => typeof x === "string");
  const allowed = new Set(memberships.filter((m) => m.user_id === userId && ["owner", "admin"].includes(m.role) && m.active && !m.support).map((m) => m.org_id));
  return [...new Set(asked)].filter((id) => allowed.has(id));
}

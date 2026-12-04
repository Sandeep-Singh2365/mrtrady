import type { Request } from "express";
import { sql } from "./db";

/**
 * Postgres-backed rate limits: shared by every API instance (Vercel functions, containers), no Redis needed.
 * Each rule is a fixed window: at most `max` hits per `windowSec` for one subject (IP, email, user).
 */
export type Rule = { name: string; max: number; windowSec: number };

export const RULES = {
  loginIp: { name: "login-ip", max: 30, windowSec: 15 * 60 },
  loginEmail: { name: "login-email", max: 10, windowSec: 15 * 60 },
  signupIp: { name: "signup-ip", max: 10, windowSec: 60 * 60 },
  recoverEmail: { name: "recover-email", max: 3, windowSec: 60 * 60 },
  recoverIp: { name: "recover-ip", max: 10, windowSec: 60 * 60 },
  verifyIp: { name: "verify-ip", max: 30, windowSec: 15 * 60 },
  refreshIp: { name: "refresh-ip", max: 300, windowSec: 15 * 60 },
  mfaUser: { name: "mfa-user", max: 10, windowSec: 15 * 60 },
  passwordUser: { name: "password-user", max: 10, windowSec: 60 * 60 },
  /** Signed-out calls (public quote, booking and portal pages): per IP. */
  anonIp: { name: "anon-ip", max: 240, windowSec: 60 },
  demoIp: { name: "demo-ip", max: 10, windowSec: 60 * 60 },
  /** Server-side AI calls (pay-per-use): per user. */
  aiUser: { name: "ai-user", max: 60, windowSec: 60 * 60 },
} satisfies Record<string, Rule>;

export class RateLimitError extends Error {
  status = 429;
  code = "over_request_rate_limit";
  constructor(public retryAfterSec: number) {
    const mins = Math.ceil(retryAfterSec / 60);
    super(retryAfterSec < 90 ? "Too many attempts. Please wait a minute and try again." : `Too many attempts. Please try again in ${mins} minutes.`);
  }
}

/** Client IP. On Vercel the platform sets x-vercel-forwarded-for / x-real-ip; elsewhere the first x-forwarded-for hop. */
export function clientIp(req: Request): string {
  const h = (n: string) => { const v = req.headers[n]; return (Array.isArray(v) ? v[0] : v)?.split(",")[0]?.trim(); };
  return h("x-vercel-forwarded-for") || h("x-real-ip") || h("x-forwarded-for") || req.ip || "unknown";
}

/** Counts a hit for each (rule, subject) pair; throws RateLimitError when any is over its limit. */
export async function limit(...checks: Array<[Rule, string | null | undefined]>) {
  for (const [rule, subject] of checks) {
    if (!subject) continue;
    const r = await sql(`select hits, reset_at from auth.rate_limit_hit($1, $2)`, [`${rule.name}:${subject.toLowerCase()}`, rule.windowSec]);
    const row = r.rows[0] as { hits: number; reset_at: Date } | undefined;
    if (row && row.hits > rule.max) throw new RateLimitError(Math.max(1, Math.ceil((new Date(row.reset_at).getTime() - Date.now()) / 1000)));
  }
}

/** Clears a subject's counter (e.g. after a successful sign-in, so a few typos earlier don't linger). */
export async function resetLimit(rule: Rule, subject: string) {
  await sql(`delete from auth.rate_limits where key = $1`, [`${rule.name}:${subject.toLowerCase()}`]);
}

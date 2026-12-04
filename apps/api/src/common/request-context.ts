import { AsyncLocalStorage } from "node:async_hooks";
import type { Request as ExpressRequest } from "express";
import { config } from "../config";
import type { Claims } from "./db";
import { verifyToken } from "./jwt";
import { DEFAULT_TIME_ZONE, isTimeZone } from "@mrtrady/domain/local-time";

export type Ctx = {
  request: Request;
  token: string | null;
  claims: Claims | null;
  /** The caller's timezone (x-mt-tz header), for "today"/"this week" maths. */
  timeZone?: string;
  /** Per-request database client, created on first use (see data-access/request-db.ts). */
  db?: unknown;
};
export const als = new AsyncLocalStorage<Ctx>();
export const currentCtx = () => als.getStore();
/** The incoming request being handled (a Web Request with the public app origin), e.g. to build links. */
export function currentRequest(): Request {
  const ctx = currentCtx();
  if (!ctx) throw new Error("currentRequest() called outside a request");
  return ctx.request;
}

/** Timezone sent by the browser (or mobile app); falls back to the default when missing or invalid. */
export function timeZoneFrom(req: ExpressRequest): string {
  const tz = req.headers["x-mt-tz"];
  const v = Array.isArray(tz) ? tz[0] : tz;
  return isTimeZone(v) ? v : (process.env["DEFAULT_TIME_ZONE"] ?? DEFAULT_TIME_ZONE);
}

export const ACCESS_COOKIE = "mt_at";
export const REFRESH_COOKIE = "mt_rt";

/** Token from "Authorization: Bearer" (mobile app) or the httpOnly cookie (web app). */
export function tokenFrom(req: ExpressRequest): string | null {
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ")) return h.slice(7);
  return (req as any).cookies?.[ACCESS_COOKIE] ?? null;
}

/** True when the user has two-step sign-in on but this session hasn't entered a code yet. */
export const mfaPending = (claims: Claims | null) => !!claims && claims["mfa"] === true && claims["aal"] !== "aal2";

/**
 * The caller's verified claims. A session still waiting for its two-step code counts as signed out
 * (claims null, mfaPending true) everywhere except the auth endpoints, which pass allowPartial.
 */
export async function claimsFrom(req: ExpressRequest, opts: { allowPartial?: boolean } = {}) {
  const token = tokenFrom(req);
  const claims = token ? await verifyToken(token) : null;
  if (!claims) return { token: null, claims: null, mfaPending: false };
  if (mfaPending(claims) && !opts.allowPartial) return { token: null, claims: null, mfaPending: true };
  return { token, claims, mfaPending: mfaPending(claims) };
}
export const MFA_REQUIRED = { error: "Enter your two-step code to continue", code: "mfa_required" } as const;

/** Builds a Web Request from Express, with the public origin (the app is served behind the Next.js proxy). */
export function toWebRequest(req: ExpressRequest, body?: Buffer | string | null): Request {
  // Links built by server code (getRequest().url) must point at the public web app, not the API host behind the proxy.
  const origin = config.publicAppUrl.replace(/\/$/, "");
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
  const init: RequestInit = { method: req.method, headers };
  if (body != null && req.method !== "GET" && req.method !== "HEAD") init.body = body as any;
  return new Request(origin + req.originalUrl, init);
}

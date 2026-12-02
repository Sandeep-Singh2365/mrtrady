import { AsyncLocalStorage } from "node:async_hooks";
import type { Request as ExpressRequest } from "express";
import { config } from "../config";
import type { Claims } from "./db";
import { verifyToken } from "./jwt";

export type Ctx = { request: Request; token: string | null; claims: Claims | null };
export const als = new AsyncLocalStorage<Ctx>();
export const currentCtx = () => als.getStore();

export const ACCESS_COOKIE = "mt_at";
export const REFRESH_COOKIE = "mt_rt";

/** Token from "Authorization: Bearer" (mobile app) or the httpOnly cookie (web app). */
export function tokenFrom(req: ExpressRequest): string | null {
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ")) return h.slice(7);
  return (req as any).cookies?.[ACCESS_COOKIE] ?? null;
}

export async function claimsFrom(req: ExpressRequest) {
  const token = tokenFrom(req);
  const claims = token ? await verifyToken(token) : null;
  return { token: claims ? token : null, claims };
}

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

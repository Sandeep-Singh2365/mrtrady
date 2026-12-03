import { All, Controller, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { config } from "../config";
import { mfaPending, tokenFrom } from "../common/request-context";
import { verifyToken } from "../common/jwt";
import { postgrestFetch } from "../common/postgrest-fetch";
import { RULES, RateLimitError, clientIp, limit } from "../common/rate-limit";

// Headers PostgREST understands; everything else is dropped.
const FORWARD_REQ = ["accept", "content-type", "prefer", "range", "range-unit", "accept-profile", "content-profile"];
const FORWARD_RES = ["content-type", "content-range", "preference-applied", "location"];

/**
 * Data gateway: the web/mobile apps send PostgREST-style queries (the same queries the Lovable code used)
 * to /api/data/*. We authenticate the session here and forward to the internal PostgREST with the user's JWT.
 * PostgREST switches to the "authenticated" role and sets request.jwt.claims, so every RLS policy applies unchanged.
 */
@Controller("api/data")
export class DataController {
  @All("*path")
  async proxy(@Req() req: Request, @Res() res: Response) {
    const token = tokenFrom(req);
    let auth: string | undefined;
    if (token) {
      const claims = await verifyToken(token);
      if (!claims) return res.status(401).json({ code: "PGRST301", message: "JWT expired", hint: "refresh" });
      if (mfaPending(claims)) return res.status(403).json({ code: "mfa_required", message: "Enter your two-step code to continue" });
      auth = `Bearer ${token}`;
    }
    if (!auth) {
      try { await limit([RULES.anonIp, clientIp(req)]); }
      catch (e) {
        if (e instanceof RateLimitError) { res.setHeader("Retry-After", String(e.retryAfterSec)); return res.status(429).json({ code: e.code, message: e.message }); }
        throw e;
      }
    }
    const sub = req.originalUrl.replace(/^\/api\/data/, "") || "/";
    const headers: Record<string, string> = {};
    for (const h of FORWARD_REQ) { const v = req.headers[h]; if (typeof v === "string") headers[h] = v; }
    if (auth) headers["authorization"] = auth;
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : (req.body as Buffer | undefined);
    let upstream: globalThis.Response;
    try {
      upstream = await postgrestFetch(config.postgrestUrl + sub, { method: req.method, headers, body: body?.length ? new Uint8Array(body) : undefined });
    } catch (e) {
      console.error("[data] PostgREST unreachable", e);
      return res.status(503).json({ code: "PGRST000", message: "Database API is unavailable" });
    }
    res.status(upstream.status);
    for (const h of FORWARD_RES) { const v = upstream.headers.get(h); if (v) res.setHeader(h, v); }
    res.send(Buffer.from(await upstream.arrayBuffer()));
  }
}

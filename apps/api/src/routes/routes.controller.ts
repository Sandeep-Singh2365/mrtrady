import { All, Controller, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { als, claimsFrom, toWebRequest } from "../common/request-context";
import { apiRoutes } from "./registry.generated";

// "/api/public/oauth/$provider" -> regex with named param "provider"
const compiled = apiRoutes.map((r) => {
  const names: string[] = [];
  const re = new RegExp("^" + r.path.replace(/\$([a-zA-Z_]+)/g, (_, n) => { names.push(n); return "([^/]+)"; }) + "/?$");
  return { ...r, re, names };
});

export function matchRoute(pathname: string) {
  for (const r of compiled) {
    const m = r.re.exec(pathname);
    if (m) return { route: r, params: Object.fromEntries(r.names.map((n, i) => [n, decodeURIComponent(m[i + 1]!)])) };
  }
  return null;
}

/** Public webhooks/callbacks (Stripe, Paddle, Twilio, OAuth, scheduler) — original handler files, unchanged. */
@Controller("api/public")
export class RoutesController {
  @All("*path")
  async handle(@Req() req: Request, @Res() res: Response) {
    const url = new URL(req.originalUrl, "http://x");
    const hit = matchRoute(url.pathname);
    const handler = hit?.route.handlers[req.method as "GET"];
    if (!hit || !handler) return res.status(404).json({ error: "Not found" });
    const request = toWebRequest(req, Buffer.isBuffer(req.body) ? req.body : null);
    const { token, claims } = await claimsFrom(req);
    try {
      const out = await als.run({ request, token, claims }, () => handler({ request, params: hit.params }));
      res.status(out.status);
      out.headers.forEach((v, k) => res.setHeader(k, v));
      return res.send(Buffer.from(await out.arrayBuffer()));
    } catch (e) {
      console.error(`[route ${url.pathname}]`, e);
      return res.status(500).json({ error: "Internal error" });
    }
  }
}

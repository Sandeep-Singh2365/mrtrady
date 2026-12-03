import { All, Controller, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { RULES, RateLimitError, clientIp, limit } from "../common/rate-limit";
import { MFA_REQUIRED, als, claimsFrom, toWebRequest } from "../common/request-context";
import { runServerFn, type ServerFnMeta } from "../compat/react-start";
import { serverFnModules } from "./registry.generated";

// id "voice.transcribeMemo" -> src/app/lib/voice.functions.ts, export transcribeMemo
const table = new Map<string, ServerFnMeta>();
for (const [mod, exports] of Object.entries(serverFnModules)) {
  for (const [name, v] of Object.entries(exports)) {
    const meta = (v as any)?.__mt_serverFn as ServerFnMeta | undefined;
    if (meta) table.set(`${mod}.${name}`, meta);
  }
}
export const serverFnIds = () => [...table.keys()];

/**
 * Server functions (ported 1:1 from the Lovable *.functions.ts files).
 * Web client stubs call POST /api/fn/<id> with { data } and receive the handler's return value as JSON.
 */
@Controller("api/fn")
export class FunctionsController {
  @All(":id")
  async call(@Req() req: Request, @Res() res: Response, @Param("id") id: string) {
    const meta = table.get(id);
    if (!meta) return res.status(404).json({ error: `Unknown server function ${id}` });
    let input: unknown;
    try {
      if (req.method === "GET") input = req.query["data"] ? JSON.parse(String(req.query["data"])) : undefined;
      else input = Buffer.isBuffer(req.body) && req.body.length ? JSON.parse(req.body.toString("utf8")).data : undefined;
    } catch { return res.status(400).json({ error: "Invalid JSON body" }); }
    const { token, claims, mfaPending } = await claimsFrom(req);
    if (mfaPending) return res.status(403).json(MFA_REQUIRED);
    try {
      if (!claims) await limit([RULES.anonIp, clientIp(req)]);
      if (id.endsWith(".startDemoSession")) await limit([RULES.demoIp, clientIp(req)]);
    } catch (e) {
      if (e instanceof RateLimitError) { res.setHeader("Retry-After", String(e.retryAfterSec)); return res.status(429).json({ error: e.message, code: e.code }); }
      throw e;
    }
    const request = toWebRequest(req, Buffer.isBuffer(req.body) ? req.body : null);
    try {
      const result = await als.run({ request, token, claims }, () => runServerFn(meta, input, {}));
      if (result instanceof Response) {
        res.status(result.status);
        result.headers.forEach((v, k) => res.setHeader(k, v));
        return res.send(Buffer.from(await result.arrayBuffer()));
      }
      return res.json({ result: result ?? null });
    } catch (e: any) {
      const status = e?.status === 401 || /^Unauthorized/.test(e?.message ?? "") ? 401 : 400;
      if (status !== 401) console.error(`[fn ${id}]`, e);
      return res.status(status).json({ error: e?.message ?? "Request failed" });
    }
  }
}

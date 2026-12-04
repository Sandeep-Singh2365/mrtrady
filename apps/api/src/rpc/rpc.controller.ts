import { Controller, HttpCode, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { decodeWire, encodeWire, WIRE_CONTENT_TYPE } from "@mrtrady/domain/wire";
import { RULES, RateLimitError, clientIp, limit } from "../common/rate-limit";
import { MFA_REQUIRED, als, claimsFrom, timeZoneFrom, toWebRequest } from "../common/request-context";
import { isProcedure, PROCEDURE, requireUser, runProcedure, type Access } from "./procedure";
import { procedureModules, repositoryModules } from "./registry.generated";

/** Repository namespaces a signed-out visitor may call (public pages). Everything else needs a signed-in user. */
const PUBLIC_REPOSITORIES = new Set(["publicPlans", "platformPublic"]);
/** Procedures with their own stricter rate limit for signed-out callers. */
const EXPENSIVE = new Set(["demo.startDemoSession"]);

type Entry = { access: Access; invoke: (args: unknown[]) => unknown };
const table = new Map<string, Entry>();

const isRepoObject = (name: string, v: unknown) =>
  (name.endsWith("Repo") || name === "workflows") && !!v && typeof v === "object" && !Array.isArray(v);

for (const exports of Object.values(repositoryModules)) {
  for (const [name, obj] of Object.entries(exports)) {
    if (!isRepoObject(name, obj)) continue;
    const ns = name.replace(/Repo$/, "");
    for (const [method, fn] of Object.entries(obj as Record<string, unknown>)) {
      if (typeof fn !== "function") continue;
      const id = `${ns}.${method}`;
      if (table.has(id)) throw new Error(`Duplicate RPC id ${id}`);
      table.set(id, { access: PUBLIC_REPOSITORIES.has(ns) ? "public" : "user", invoke: (args) => (fn as (...a: unknown[]) => unknown).apply(obj, args) });
    }
  }
}
for (const [mod, exports] of Object.entries(procedureModules)) {
  for (const [name, v] of Object.entries(exports)) {
    if (!isProcedure(v)) continue;
    const id = `${mod}.${name}`;
    if (table.has(id)) throw new Error(`Duplicate RPC id ${id}`);
    const meta = v[PROCEDURE];
    table.set(id, { access: meta.access, invoke: (args) => runProcedure(meta, args[0]) });
  }
}
export const rpcIds = () => [...table.keys()].sort();

const statusOf = (e: unknown) => {
  const s = (e as { status?: unknown })?.status;
  if (typeof s === "number" && s >= 400 && s < 600) return s;
  return /^Unauthorized/.test((e as Error)?.message ?? "") ? 401 : 400;
};

/**
 * The browser's only way to read or change data: POST /api/rpc/<namespace>.<method>
 * Body (wire format): { "args": [...] }. Response: { "result": ... } or { "error": message, "code"?: string }.
 * Runs with the caller's identity (row-level security applies) and timezone.
 */
@Controller("api/rpc")
export class RpcController {
  @Post(":id")
  @HttpCode(200)
  async call(@Req() req: Request, @Res() res: Response, @Param("id") id: string) {
    const entry = table.get(id);
    if (!entry) return res.status(404).json({ error: `Unknown operation ${id}` });

    let args: unknown[];
    try {
      const raw = Buffer.isBuffer(req.body) && req.body.length ? req.body.toString("utf8") : '{"args":[]}';
      const body = decodeWire<{ args?: unknown }>(raw);
      args = Array.isArray(body?.args) ? body.args : [];
    } catch { return res.status(400).json({ error: "Invalid request body" }); }

    const { token, claims, mfaPending } = await claimsFrom(req);
    if (mfaPending) return res.status(403).json(MFA_REQUIRED);
    try {
      if (!claims) await limit([RULES.anonIp, clientIp(req)]);
      if (EXPENSIVE.has(id)) await limit([RULES.demoIp, clientIp(req)]);
    } catch (e) {
      if (e instanceof RateLimitError) { res.setHeader("Retry-After", String(e.retryAfterSec)); return res.status(429).json({ error: e.message, code: e.code }); }
      throw e;
    }

    const request = toWebRequest(req, null);
    try {
      const result = await als.run({ request, token, claims, timeZone: timeZoneFrom(req) }, async () => {
        if (entry.access === "user") requireUser();
        return entry.invoke(args);
      });
      if (result instanceof Response) {
        res.status(result.status);
        result.headers.forEach((v, k) => res.setHeader(k, v));
        return res.send(Buffer.from(await result.arrayBuffer()));
      }
      res.setHeader("content-type", WIRE_CONTENT_TYPE);
      res.setHeader("cache-control", "no-store");
      return res.send(encodeWire({ result }));
    } catch (e) {
      const status = statusOf(e);
      if (status >= 500 || status === 400) console.error(`[rpc ${id}]`, e);
      const err = e as { message?: string; code?: unknown; name?: string };
      return res.status(status).json({ error: err?.message ?? "Request failed", ...(typeof err?.code === "string" ? { code: err.code } : {}), ...(err?.name && err.name !== "Error" ? { name: err.name } : {}) });
    }
  }
}

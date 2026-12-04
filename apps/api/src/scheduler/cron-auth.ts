// Bearer-secret check for scheduler endpoints. The built-in scheduler calls handlers directly with this secret.
import { createHash, timingSafeEqual } from "node:crypto";

export async function authenticateCronRequest(request: Request): Promise<Response | null> {
  const current = process.env["CRON_SECRET"];
  const previous = process.env["CRON_SECRET_PREVIOUS"];
  if (!current) return new Response("Server configuration error", { status: 500 });
  const token = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return new Response("Unauthorized", { status: 401 });
  const d = (v: string) => createHash("sha256").update(v, "utf8").digest();
  const ok = timingSafeEqual(d(token), d(current)) || (!!previous && timingSafeEqual(d(token), d(previous)));
  return ok ? null : new Response("Unauthorized", { status: 401 });
}

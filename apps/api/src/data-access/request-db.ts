// The database as the current caller. Repository code imports `db` and uses it like a client; each call is
// routed to a client bound to the request in progress (its token, so row-level security applies per user).
import { DEFAULT_TIME_ZONE, inTimeZone } from "@mrtrady/domain/local-time";
import { anonClaims } from "../common/db";
import { currentCtx } from "../common/request-context";
import { createRestClient, type RestClient } from "./rest-client";

export function requestDb(): RestClient {
  const ctx = currentCtx();
  if (!ctx) throw new Error("Database access outside a request");
  if (!ctx.db) {
    const token = ctx.token;
    ctx.db = createRestClient({ token: () => token, claims: ctx.claims ?? anonClaims });
  }
  return ctx.db as RestClient;
}

/** `db.from(...)`, `db.rpc(...)`, `db.auth.getUser()` for the caller of the current request. */
export const db: RestClient = new Proxy({} as RestClient, {
  get: (_t, prop) => {
    const client = requestDb() as unknown as Record<PropertyKey, unknown>;
    const v = client[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(client) : v;
  },
});

/** The caller's timezone. */
export const requestTimeZone = () => currentCtx()?.timeZone ?? DEFAULT_TIME_ZONE;
/** An instant as a date in the caller's timezone (getDate, startOfDay... use their calendar). */
export const userTime = (d: Date | number) => inTimeZone(d, requestTimeZone());
/** Now, in the caller's timezone. */
export const userNow = () => userTime(Date.now());

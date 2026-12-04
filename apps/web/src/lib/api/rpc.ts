// Calls the API's operations: POST /api/rpc/<namespace>.<method> with positional arguments in the wire format
// (dates, sets and undefined survive the trip). Types come from the API code (lib/api/contracts, generated).
import { decodeWire, encodeWire, WIRE_CONTENT_TYPE, WireError } from "@mrtrady/domain/wire";
import { apiFetch } from "./http";

/** Error from the API with its HTTP status (and code / original error name when given). */
export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string, name?: string) {
    super(message);
    if (name) this.name = name;
  }
}

export async function callApi<T = unknown>(id: string, args: unknown[]): Promise<T> {
  const r = await apiFetch(`/api/rpc/${id}`, { method: "POST", headers: { "content-type": WIRE_CONTENT_TYPE }, body: encodeWire({ args }) });
  const type = r.headers.get("content-type") ?? "";
  if (type.startsWith(WIRE_CONTENT_TYPE)) return decodeWire<{ result: T }>(await r.text()).result;
  if (type.includes("application/json")) {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(body?.error ?? "Request failed", r.status, body?.code, body?.name);
    return body as T;
  }
  if (!r.ok) throw new ApiError((await r.text().catch(() => "")) || "Request failed", r.status);
  return r as unknown as T;   // a file (e.g. a PDF)
}

type Fn = (...a: any[]) => any;
/** The browser view of a server object: same methods, each returning a Promise of the awaited result. */
export type Remote<T> = { [K in keyof T]: T[K] extends Fn ? (...a: Parameters<T[K]>) => Promise<Awaited<ReturnType<T[K]>>> : never };

/** A server repository as a local object: remote<typeof Server.jobsRepo>("jobs").forSchedule(from, to). */
export function remote<T extends object>(namespace: string): Remote<T> {
  const cache = new Map<PropertyKey, Fn>();
  return new Proxy({} as object, {
    get(_t, prop) {
      if (typeof prop !== "string" || prop === "then" || prop === "toJSON") return undefined;
      let f = cache.get(prop);
      if (!f) { f = (...args: unknown[]) => callApi(`${namespace}.${prop}`, args); cache.set(prop, f); }
      return f;
    },
  }) as Remote<T>;
}

type ProcedureLike = (...a: any[]) => any;
/** The browser view of a server procedure: call it with its input, get its result. */
export type RemoteProcedure<P extends ProcedureLike> = (...input: Parameters<P>) => Promise<Awaited<ReturnType<P>>>;

/** A server procedure as a local function: procedure<typeof Server.sendInvoice>("send.sendInvoice")({ invoiceId }). */
export function procedure<P extends ProcedureLike>(id: string): RemoteProcedure<P> {
  return ((...input: unknown[]) => callApi(id, input.length && input[0] !== undefined ? [input[0]] : [])) as RemoteProcedure<P>;
}

/** Adds methods that run in the browser (uploads, the session) to a remote repository, under the same names. */
export function withLocal<R extends object, L extends object>(server: R, local: L): Omit<R, keyof L> & L {
  return new Proxy(local, {
    get(target, prop) { return prop in target ? (target as Record<PropertyKey, unknown>)[prop] : (server as Record<PropertyKey, unknown>)[prop]; },
  }) as Omit<R, keyof L> & L;
}

export { WireError };

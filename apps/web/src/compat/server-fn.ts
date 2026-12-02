// Client side of the server functions. The implementations live in apps/api/src/app/lib/*.functions.ts
// (moved there unchanged) and are served by NestJS at /api/fn/<module>.<export>.
import { apiFetch } from "@/integrations/supabase/client";

export type ServerFnCall = (arg?: { data?: any }) => Promise<any>;
/** Shape of a server function as seen by the browser (types come from src/lib/fn-types). */
export type ServerFn<In, Out> = (arg?: { data?: In }) => Promise<Awaited<Out>>;

export class ServerFnError extends Error { constructor(message: string, public status: number) { super(message); } }

export function serverFn<T = ServerFnCall>(id: string, method: "GET" | "POST" = "POST"): T {
  const call: ServerFnCall = async (arg) => {
    const init: RequestInit = method === "GET"
      ? { method: "GET" }
      : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: arg?.data }) };
    const url = method === "GET" && arg?.data !== undefined ? `/api/fn/${id}?data=${encodeURIComponent(JSON.stringify(arg.data))}` : `/api/fn/${id}`;
    const r = await apiFetch(url, init);
    const type = r.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) {
      if (!r.ok) throw new ServerFnError(await r.text(), r.status);
      return r as unknown;   // e.g. a file Response
    }
    const body = await r.json();
    if (!r.ok) throw new ServerFnError(body?.error ?? "Request failed", r.status);
    return body.result;
  };
  return call as unknown as T;
}

/** Same as TanStack's useServerFn: returns a callable. */
export const useServerFn = <T,>(fn: T) => fn;
/** Kept for imports that only need the types. */
export const createServerFn = () => { throw new Error("createServerFn runs on the API, not in the browser"); };

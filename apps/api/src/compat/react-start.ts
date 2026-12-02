// Server-side stand-in for "@tanstack/react-start" so the original *.functions.ts files run unchanged in NestJS.
// createServerFn(...).middleware([...]).inputValidator(fn).handler(fn) builds a callable that the
// FunctionsController exposes at POST/GET /api/fn/<module>.<export>.

export type Middleware = { __mt_middleware: true; run: (ctx: Record<string, unknown>) => Promise<Record<string, unknown>> };
export type ServerFnMeta = { method: "GET" | "POST"; middleware: Middleware[]; validate?: (i: any) => any; handler: (a: { data: any; context: any }) => any };
export type ServerFn<I, O> = ((arg?: { data?: I }) => Promise<Awaited<O>>) & { __mt_serverFn: ServerFnMeta };

// In = what the caller passes as { data }, D = what the handler receives (validator output), C = middleware context.
class Builder<In = undefined, D = undefined, C = {}> {
  constructor(private m: { method: "GET" | "POST"; middleware: Middleware[]; validate?: (i: any) => any }) {}
  middleware(mws: Middleware[]) { return new Builder<In, D, C & { supabase: any; userId: string; claims: any }>({ ...this.m, middleware: [...this.m.middleware, ...mws] }); }
  inputValidator<NI, NO>(fn: (i: NI) => NO) { return new Builder<NI, NO, C>({ ...this.m, validate: fn }); }
  validator<NI, NO>(fn: (i: NI) => NO) { return this.inputValidator<NI, NO>(fn); }
  handler<O>(fn: (a: { data: D; context: C }) => O): ServerFn<In, O> {
    const meta: ServerFnMeta = { ...this.m, handler: fn as any };
    const call = (async (arg?: { data?: In }) => runServerFn(meta, arg?.data, {})) as ServerFn<In, O>;
    call.__mt_serverFn = meta;
    return call;
  }
}

export async function runServerFn(meta: ServerFnMeta, input: unknown, base: Record<string, unknown>) {
  let context: Record<string, unknown> = { ...base };
  for (const mw of meta.middleware) context = { ...context, ...(await mw.run(context)) };
  const data = meta.validate ? meta.validate(input) : input;
  return meta.handler({ data, context });
}

export function createServerFn(opts?: { method?: "GET" | "POST" }) {
  return new Builder({ method: opts?.method ?? "GET", middleware: [] });
}

/** Only used by middleware files; ours are replaced, but keep the API for anything that imports it. */
export function createMiddleware(_o?: unknown) {
  return { server: (fn: (a: { next: (r?: { context?: Record<string, unknown> }) => any; context: any }) => any): Middleware => ({
    __mt_middleware: true,
    run: async (ctx) => {
      let out: Record<string, unknown> = {};
      await fn({ context: ctx, next: (r) => { out = r?.context ?? {}; return r; } });
      return out;
    },
  }) };
}

/** Client-side hook in the web app; on the server it is the identity. */
export const useServerFn = <T>(fn: T) => fn;

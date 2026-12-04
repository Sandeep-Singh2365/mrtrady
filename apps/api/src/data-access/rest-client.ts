import { PostgrestClient } from "@supabase/postgrest-js";
import type { Database } from "@mrtrady/domain/database.types";
import { config } from "../config";
import type { Claims } from "../common/db";
import { getServiceToken } from "../common/jwt";
import { postgrestFetch } from "../common/postgrest-fetch";
import { storage, guessType } from "../storage/storage.service";
import { authService } from "../auth/auth.service";

/**
 * Database client for server code: `.from(table)...`, `.rpc(fn)`, `.storage.from(bucket)`, `.auth`.
 * Queries are built with postgrest-js and run by the internal PostgREST as the caller's role (JWT), so
 * row-level security decides what each user can read and write. A null token runs as the anonymous role.
 */
export function createRestClient(opts: { token: () => Promise<string | null> | string | null; claims: Claims }) {
  // PostgrestClient is synchronous to build queries, so we wrap fetch to inject the (possibly refreshed) token lazily.
  const lazyFetch: typeof fetch = async (input, init) => {
    const t = await opts.token();
    const h = new Headers(init?.headers);
    if (t) h.set("Authorization", `Bearer ${t}`);
    else h.delete("Authorization");
    return postgrestFetch(input, { ...init, headers: h });
  };
  const client = new PostgrestClient<Database>(config.postgrestUrl, { fetch: lazyFetch });

  const bucketApi = (bucket: string) => ({
    async upload(path: string, body: Blob | ArrayBuffer | Uint8Array | Buffer, o?: { contentType?: string; upsert?: boolean }) {
      try {
        const buf = body instanceof Blob ? Buffer.from(await body.arrayBuffer()) : Buffer.from(body as ArrayBuffer);
        const r = await storage.upload(opts.claims, bucket, path, buf, o?.contentType ?? ((body instanceof Blob && body.type) || guessType(path)), !!o?.upsert);
        return { data: { path: r.path, id: r.id, fullPath: r.fullPath }, error: null };
      } catch (e: any) { return { data: null, error: { message: e.message, statusCode: String(e.status ?? 500) } }; }
    },
    async download(path: string) {
      try {
        const bytes = await storage.download(opts.claims, bucket, path);
        return { data: new Blob([new Uint8Array(bytes)], { type: guessType(path) }), error: null };
      } catch (e: any) { return { data: null, error: { message: e.message } }; }
    },
    async createSignedUrl(path: string, expiresIn: number) {
      try {
        const url = await storage.signedUrl(opts.claims, bucket, path, expiresIn);
        return { data: { signedUrl: config.publicAppUrl.replace(/\/$/, "") + url }, error: null };
      } catch (e: any) { return { data: null, error: { message: e.message } }; }
    },
    async remove(paths: string[]) {
      try { return { data: await storage.remove(opts.claims, bucket, paths), error: null }; }
      catch (e: any) { return { data: null, error: { message: e.message } }; }
    },
    getPublicUrl(path: string) {
      return { data: { publicUrl: `${config.publicAppUrl.replace(/\/$/, "")}/api/storage/object/public/${bucket}/${path}` } };
    },
  });

  const wrap = async <T>(fn: () => Promise<T>) => { try { return { data: await fn(), error: null as any }; } catch (e: any) { return { data: null as any, error: { message: e.message, status: e.status } }; } };

  return {
    from: client.from.bind(client) as typeof client.from,
    rpc: client.rpc.bind(client) as typeof client.rpc,
    schema: client.schema.bind(client) as typeof client.schema,
    storage: { from: bucketApi },
    auth: {
      getClaims: async () => ({ data: { claims: opts.claims }, error: null }),
      getUser: async () => {
        const u = opts.claims.sub ? await authService.getUser(opts.claims.sub) : null;
        return { data: { user: u }, error: u ? null : { message: "No user" } };
      },
      admin: {
        createUser: (a: { email: string; password?: string; email_confirm?: boolean; user_metadata?: Record<string, unknown> }) => wrap(async () => ({ user: await authService.createUser(a) })),
        deleteUser: (id: string) => wrap(async () => { await authService.deleteUser(id); return {}; }),
        updateUserById: (id: string, p: any) => wrap(async () => ({ user: await authService.updateUser(id, { ...p, data: p.user_metadata }) })),
        listUsers: (o?: { page?: number; perPage?: number }) => wrap(async () => ({ users: await authService.listUsers(o?.page ?? 1, o?.perPage ?? 50) })),
        getUserById: (id: string) => wrap(async () => ({ user: await authService.getUser(id) })),
        generateLink: (o: { type: "magiclink" | "recovery"; email: string }) => wrap(async () => {
          const t = await authService.createOneTimeToken(o.email, o.type === "recovery" ? "recovery" : "magiclink", 15);
          if (!t) throw new Error("User not found");
          const user = await authService.getUser(t.userId);
          return { user, properties: { hashed_token: t.token, action_link: `${config.publicAppUrl}/auth?${o.type}=${t.token}`, verification_type: o.type } };
        }),
      },
    },
  };
}

export type RestClient = ReturnType<typeof createRestClient>;

/** Service-role client: bypasses row-level security. Server-only (webhooks, scheduled jobs, admin tasks). */
export const adminDb = createRestClient({ token: () => getServiceToken(), claims: { role: "service_role" } });

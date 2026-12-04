// Browser data client. Keeps the exact `supabase` interface the screens and repos were written against
// (from/rpc/auth/storage), but talks to our NestJS API instead of Supabase:
//   supabase.from("jobs").select(...)  ->  /api/data/jobs?select=...   (NestJS -> PostgREST -> Neon, RLS enforced)
//   supabase.auth.*                    ->  /api/auth/*                  (httpOnly cookie session)
//   supabase.storage.from(bucket).*    ->  /api/storage/*               (S3/R2, same access rules)
import { PostgrestClient } from "@supabase/postgrest-js";
import type { Database } from "@mrtrady/domain/database.types";

const API = process.env["NEXT_PUBLIC_API_BASE"] ?? "";   // "" = same origin (Next.js proxies /api to NestJS)
const origin = () => (typeof window === "undefined" ? process.env["PUBLIC_APP_URL"] ?? "" : window.location.origin);

// ---------- session handling ----------
let refreshing: Promise<boolean> | null = null;
async function refreshSession(): Promise<boolean> {
  refreshing ??= fetch(`${API}/api/auth/refresh`, { method: "POST", credentials: "include", headers: { "x-mt-client": "web" } })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

/** fetch with the session cookie, CSRF header and one automatic refresh when the access token expired. */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const url = input.startsWith("http") ? input : `${API}${input}`;
  const go = () => {
    const headers = new Headers(init.headers);
    headers.set("x-mt-client", "web");
    return fetch(url, { ...init, headers, credentials: "include" });
  };
  let r = await go();
  if (r.status === 401 && !url.includes("/api/auth/")) {
    if (await refreshSession()) r = await go();
    else emit("SIGNED_OUT", null);
  }
  return r;
}
const dataFetch: typeof fetch = (input, init) => apiFetch(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url, init);

// postgrest-js needs an absolute base URL.
const dataBase = (API || (typeof window !== "undefined" ? window.location.origin : process.env["PUBLIC_APP_URL"] ?? "http://localhost:3000")) + "/api/data";
const rest = new PostgrestClient<Database>(dataBase, { fetch: dataFetch });

// ---------- auth ----------
export type User = {
  id: string; email: string | null; email_confirmed_at: string | null; created_at: string; last_sign_in_at: string | null;
  user_metadata: Record<string, any>; app_metadata: Record<string, any>; role: string; aud: string;
};
type AuthEvent = "INITIAL_SESSION" | "SIGNED_IN" | "SIGNED_OUT" | "TOKEN_REFRESHED" | "USER_UPDATED" | "PASSWORD_RECOVERY";
type Session = { user: User; access_token: string; expires_at?: number | undefined } | null;
const listeners = new Set<(e: AuthEvent, s: Session) => void>();
let current: { user: User | null; at: number } | null = null;
const channel = typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel("mt-auth") : null;
channel?.addEventListener("message", (m) => { current = null; listeners.forEach((l) => l(m.data as AuthEvent, null)); });

function emit(e: AuthEvent, user: User | null) {
  current = { user, at: Date.now() };
  const s = sessionOf(user);
  listeners.forEach((l) => l(e, s));
  if (e === "SIGNED_IN" || e === "SIGNED_OUT" || e === "USER_UPDATED") channel?.postMessage(e);
}
const sessionOf = (user: User | null): Session => (user ? { user, access_token: "cookie", expires_at: undefined } : null);
const authError = (body: any, status: number) => ({ message: body?.error ?? "Request failed", status, code: body?.code, name: "AuthApiError" });

async function loadUser(force = false): Promise<User | null> {
  if (!force && current && Date.now() - current.at < 30_000) return current.user;
  const r = await apiFetch("/api/auth/user");
  const user = r.ok ? ((await r.json()).user as User) : null;
  current = { user, at: Date.now() };
  return user;
}

async function authPost(path: string, body: unknown) {
  const r = await apiFetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, body: j };
}

type Factor = { id: string; status: "verified" | "unverified"; friendly_name?: string; factor_type: string; created_at: string };

const auth = {
  async getUser() {
    const user = await loadUser();
    return { data: { user }, error: user ? null : { message: "Auth session missing!", status: 401, name: "AuthSessionMissingError" } };
  },
  async getSession() {
    const user = await loadUser();
    return { data: { session: sessionOf(user) }, error: null };
  },
  async getClaims() {
    const r = await apiFetch("/api/auth/user");
    if (!r.ok) return { data: null, error: { message: "Auth session missing!", status: 401 } };
    return { data: { claims: (await r.json()).claims }, error: null };
  },
  async signInWithPassword(c: { email: string; password: string }) {
    const r = await authPost("/api/auth/token", c);
    if (!r.ok) return { data: { user: null, session: null }, error: authError(r.body, r.status) };
    emit("SIGNED_IN", r.body.user);
    return { data: { user: r.body.user as User, session: sessionOf(r.body.user) }, error: null };
  },
  async signUp(c: { email: string; password: string; options?: { data?: Record<string, unknown>; emailRedirectTo?: string } }) {
    const r = await authPost("/api/auth/signup", { email: c.email, password: c.password, data: c.options?.data });
    if (!r.ok) return { data: { user: null, session: null }, error: authError(r.body, r.status) };
    if (r.body.session) emit("SIGNED_IN", r.body.user);
    return { data: { user: r.body.user as User, session: r.body.session ? sessionOf(r.body.user) : null }, error: null };
  },
  async signOut(_o?: { scope?: string }) {
    await authPost("/api/auth/logout", {});
    emit("SIGNED_OUT", null);
    return { error: null };
  },
  async verifyOtp(c: { token_hash: string; type: string }) {
    const r = await authPost("/api/auth/verify", c);
    if (!r.ok) return { data: { user: null, session: null }, error: authError(r.body, r.status) };
    emit("SIGNED_IN", r.body.user);
    return { data: { user: r.body.user as User, session: sessionOf(r.body.user) }, error: null };
  },
  async resetPasswordForEmail(email: string, o?: { redirectTo?: string }) {
    await authPost("/api/auth/recover", { email, redirect_to: o?.redirectTo });
    return { data: {}, error: null };
  },
  async updateUser(p: { email?: string; password?: string; data?: Record<string, unknown> }) {
    const r = await apiFetch("/api/auth/user", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { data: { user: null }, error: authError(j, r.status) };
    emit("USER_UPDATED", j.user);
    return { data: { user: j.user as User }, error: null };
  },
  /** Sessions are cookie based; kept so existing calls compile. */
  async setSession(_t: { access_token: string; refresh_token: string }) {
    const user = await loadUser(true);
    return { data: { user, session: sessionOf(user) }, error: null };
  },
  async refreshSession() {
    const ok = await refreshSession();
    const user = ok ? await loadUser(true) : null;
    if (ok) emit("TOKEN_REFRESHED", user);
    return { data: { user, session: sessionOf(user) }, error: ok ? null : { message: "Session expired", status: 401 } };
  },
  onAuthStateChange(cb: (e: AuthEvent, s: Session) => void) {
    listeners.add(cb);
    void loadUser().then((u) => cb("INITIAL_SESSION", sessionOf(u)));
    return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
  },
  // Two-step sign-in with an authenticator app (TOTP). Same shapes as supabase.auth.mfa.
  mfa: {
    async listFactors() {
      const r = await apiFetch("/api/auth/factors");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { data: null, error: authError(j, r.status) };
      const all = (j.factors ?? []) as Factor[];
      return { data: { all, totp: all.filter((f) => f.factor_type === "totp"), phone: [] as Factor[] }, error: null };
    },
    async getAuthenticatorAssuranceLevel() {
      const r = await apiFetch("/api/auth/aal");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { data: { currentLevel: null as "aal1" | "aal2" | null, nextLevel: null as "aal1" | "aal2" | null, currentAuthenticationMethods: [] as unknown[] }, error: authError(j, r.status) };
      return { data: j as { currentLevel: "aal1" | "aal2" | null; nextLevel: "aal1" | "aal2" | null; currentAuthenticationMethods: unknown[] }, error: null };
    },
    async enroll(o: { factorType: "totp"; friendlyName?: string }) {
      const r = await authPost("/api/auth/factors", { friendly_name: o?.friendlyName });
      if (!r.ok) return { data: null, error: authError(r.body, r.status) };
      return { data: r.body as Factor & { type: "totp"; totp: { qr_code: string; secret: string; uri: string } }, error: null };
    },
    async unenroll(o: { factorId: string }) {
      const r = await apiFetch(`/api/auth/factors/${encodeURIComponent(o.factorId)}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { data: null, error: authError(j, r.status) };
      current = null;
      return { data: { id: o.factorId }, error: null };
    },
    async challengeAndVerify(o: { factorId: string; code: string }) {
      const r = await authPost(`/api/auth/factors/${encodeURIComponent(o.factorId)}/verify`, { code: o.code });
      if (!r.ok) return { data: null, error: authError(r.body, r.status) };
      emit("SIGNED_IN", r.body.user);
      return { data: { user: r.body.user as User }, error: null };
    },
  },
};

// ---------- storage ----------
function storageBucket(bucket: string) {
  const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");
  return {
    async upload(path: string, file: Blob | ArrayBuffer | File, o?: { contentType?: string; upsert?: boolean; cacheControl?: string }) {
      const headers: Record<string, string> = { "content-type": o?.contentType ?? ((file as Blob).type || "application/octet-stream") };
      if (o?.upsert) headers["x-upsert"] = "true";
      const r = await apiFetch(`/api/storage/object/${bucket}/${enc(path)}`, { method: "POST", headers, body: file as BodyInit });
      const j = await r.json().catch(() => ({}));
      return r.ok ? { data: { path: j.path as string, id: j.Id as string, fullPath: j.Key as string }, error: null } : { data: null, error: { message: j.error ?? "Upload failed", statusCode: String(r.status) } };
    },
    async download(path: string) {
      const r = await apiFetch(`/api/storage/object/authenticated/${bucket}/${enc(path)}`);
      return r.ok ? { data: await r.blob(), error: null } : { data: null, error: { message: "Object not found", statusCode: String(r.status) } };
    },
    async createSignedUrl(path: string, expiresIn: number, o?: { download?: string | boolean }) {
      const r = await apiFetch(`/api/storage/object/sign/${bucket}/${enc(path)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expiresIn }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { data: null, error: { message: j.error ?? "Object not found" } };
      const dl = o?.download ? `?download=${typeof o.download === "string" ? encodeURIComponent(o.download) : ""}` : "";
      return { data: { signedUrl: origin() + j.signedURL + dl }, error: null };
    },
    async createSignedUrls(paths: string[], expiresIn: number) {
      const out = await Promise.all(paths.map(async (p) => ({ path: p, ...(await this.createSignedUrl(p, expiresIn)) })));
      return { data: out.map((o) => ({ path: o.path, signedUrl: o.data?.signedUrl ?? "", error: o.error?.message ?? null })), error: null };
    },
    async remove(paths: string[]) {
      const r = await apiFetch(`/api/storage/object/${bucket}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ prefixes: paths }) });
      return r.ok ? { data: await r.json(), error: null } : { data: null, error: { message: "Delete failed" } };
    },
    getPublicUrl(path: string) {
      return { data: { publicUrl: `${origin()}/api/storage/object/public/${bucket}/${enc(path)}` } };
    },
  };
}

export const supabase = {
  from: rest.from.bind(rest) as typeof rest.from,
  rpc: rest.rpc.bind(rest) as typeof rest.rpc,
  schema: rest.schema.bind(rest) as typeof rest.schema,
  auth,
  storage: { from: storageBucket },
};

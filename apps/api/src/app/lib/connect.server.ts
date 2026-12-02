// Each business's own connections: accounting (Xero, MYOB, QuickBooks) and payments (Stripe Connect, Square).
// Every provider switches on when its platform app keys are set; tokens are stored encrypted.
const env = (k: string) => process.env[k] || "";
const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export type Provider = "xero" | "myob" | "quickbooks" | "stripe" | "square";
type Cfg = { auth: string; token: string; scope: string; id: string; secret: string; kind: "accounting" | "payments" };
export const PROVIDERS: Record<Provider, Cfg> = {
  xero: { auth: "https://login.xero.com/identity/connect/authorize", token: "https://identity.xero.com/connect/token", scope: "openid profile email offline_access accounting.transactions accounting.contacts accounting.settings", id: "XERO_CLIENT_ID", secret: "XERO_CLIENT_SECRET", kind: "accounting" },
  myob: { auth: "https://secure.myob.com/oauth2/account/authorize", token: "https://secure.myob.com/oauth2/v1/authorize", scope: "CompanyFile", id: "MYOB_CLIENT_ID", secret: "MYOB_CLIENT_SECRET", kind: "accounting" },
  quickbooks: { auth: "https://appcenter.intuit.com/connect/oauth2", token: "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", scope: "com.intuit.quickbooks.accounting", id: "QBO_CLIENT_ID", secret: "QBO_CLIENT_SECRET", kind: "accounting" },
  stripe: { auth: "https://connect.stripe.com/oauth/authorize", token: "https://connect.stripe.com/oauth/token", scope: "read_write", id: "STRIPE_CONNECT_CLIENT_ID", secret: "STRIPE_SECRET_KEY", kind: "payments" },
  square: { auth: "https://connect.squareup.com/oauth2/authorize", token: "https://connect.squareup.com/oauth2/token", scope: "PAYMENTS_WRITE PAYMENTS_READ MERCHANT_PROFILE_READ DEVICE_CREDENTIAL_MANAGEMENT", id: "SQUARE_APP_ID", secret: "SQUARE_APP_SECRET", kind: "payments" },
};

export function providerReady(p: Provider) {
  return !!(env(PROVIDERS[p].id) && env(PROVIDERS[p].secret) && env("INTEGRATIONS_ENC_KEY"));
}

async function aesKey() {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(env("INTEGRATIONS_ENC_KEY")));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function seal(obj: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), enc.encode(JSON.stringify(obj))));
  return `${b64(iv)}.${b64(ct)}`;
}
export async function unseal<T = Record<string, unknown>>(s: string | null): Promise<T | null> {
  if (!s) return null;
  const [iv, ct] = s.split(".");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv!) }, await aesKey(), unb64(ct!));
  return JSON.parse(dec.decode(pt)) as T;
}

async function sign(text: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env("INTEGRATIONS_ENC_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(text)))).replace(/[+/=]/g, "");
}
/** State ties the callback to the business and person who started it (valid 10 minutes, usable once). */
export async function makeState(orgId: string, userId: string, p: Provider) {
  const body = `${orgId}.${userId}.${p}.${Date.now()}`;
  return `${body}.${await sign(body)}`;
}
export async function readState(state: string) {
  const parts = state.split(".");
  if (parts.length !== 5) return null;
  const body = parts.slice(0, 4).join(".");
  if ((await sign(body)) !== parts[4]) return null;
  if (Date.now() - Number(parts[3]) > 10 * 60e3) return null;
  return { orgId: parts[0]!, userId: parts[1]!, provider: parts[2] as Provider, sig: parts[4]! };
}

export function authorizeUrl(p: Provider, redirectUri: string, state: string) {
  const c = PROVIDERS[p];
  const u = new URL(c.auth);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", env(c.id));
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("scope", c.scope);
  u.searchParams.set("state", state);
  if (p === "square") u.searchParams.set("session", "false");
  return u.toString();
}

export async function exchangeCode(p: Provider, code: string, redirectUri: string, extra: Record<string, string> = {}) {
  const c = PROVIDERS[p];
  let r: Response;
  if (p === "square") {
    r = await fetch(c.token, { method: "POST", headers: { "Content-Type": "application/json", "Square-Version": "2024-10-17" }, body: JSON.stringify({ client_id: env(c.id), client_secret: env(c.secret), code, grant_type: "authorization_code", redirect_uri: redirectUri }) });
  } else if (p === "stripe") {
    r = await fetch(c.token, { method: "POST", headers: { Authorization: `Bearer ${env(c.secret)}`, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code }) });
  } else {
    r = await fetch(c.token, { method: "POST", headers: { Authorization: `Basic ${btoa(`${env(c.id)}:${env(c.secret)}`)}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri, ...(p === "myob" ? { client_id: env(c.id), client_secret: env(c.secret), scope: c.scope } : {}) }) });
  }
  const text = await r.text();
  if (!r.ok) throw new Error(`${p} sign-in failed [${r.status}]: ${text.slice(0, 300)}`);
  const t = JSON.parse(text);
  return { ...t, ...extra, obtained_at: Date.now() } as Record<string, unknown>;
}

export async function refreshToken(p: Provider, tok: Record<string, unknown>) {
  const c = PROVIDERS[p];
  const r = await fetch(c.token, { method: "POST", headers: { Authorization: `Basic ${btoa(`${env(c.id)}:${env(c.secret)}`)}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: String(tok["refresh_token"]), ...(p === "myob" ? { client_id: env(c.id), client_secret: env(c.secret) } : {}) }) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${p} token refresh failed [${r.status}]: ${text.slice(0, 300)}`);
  return { ...tok, ...JSON.parse(text), obtained_at: Date.now() } as Record<string, unknown>;
}

export const tokenExpired = (t: Record<string, unknown>) => Date.now() > Number(t["obtained_at"] ?? 0) + (Number(t["expires_in"] ?? 1800) - 120) * 1000;

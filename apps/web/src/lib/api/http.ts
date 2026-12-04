// HTTP to the Mr Trady API: session cookie, CSRF header, the device timezone, and one automatic session
// refresh when the access token has expired.
import { deviceTimeZone } from "@mrtrady/domain/local-time";

export const API_BASE = process.env["NEXT_PUBLIC_API_BASE"] ?? "";   // "" = same origin (Next.js proxies /api to NestJS)
export const appOrigin = () => (typeof window === "undefined" ? process.env["PUBLIC_APP_URL"] ?? "" : window.location.origin);

const sessionLost = new Set<() => void>();
/** Called when a request finds the session gone (refresh failed). */
export const onSessionLost = (fn: () => void) => { sessionLost.add(fn); return () => { sessionLost.delete(fn); }; };

let refreshing: Promise<boolean> | null = null;
export async function refreshSession(): Promise<boolean> {
  refreshing ??= fetch(`${API_BASE}/api/auth/refresh`, { method: "POST", credentials: "include", headers: { "x-mt-client": "web" } })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

const tz = deviceTimeZone();

/** fetch with the session cookie, CSRF header, timezone and one automatic refresh when the access token expired. */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const url = input.startsWith("http") ? input : `${API_BASE}${input}`;
  const go = () => {
    const headers = new Headers(init.headers);
    headers.set("x-mt-client", "web");
    headers.set("x-mt-tz", tz);
    return fetch(url, { ...init, headers, credentials: "include" });
  };
  let r = await go();
  if (r.status === 401 && !url.includes("/api/auth/")) {
    if (await refreshSession()) r = await go();
    else sessionLost.forEach((f) => f());
  }
  return r;
}

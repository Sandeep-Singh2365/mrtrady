import { SignJWT, jwtVerify } from "jose";
import { config } from "../config";
import type { Claims } from "./db";

const key = new TextEncoder().encode(config.jwtSecret);

/**
 * Access token: valid for PostgREST (role + sub) and for our own API.
 * aal: "aal2" once this session passed a two-step code. mfa: true when the user has two-step sign-in turned on,
 * so an aal1 token with mfa=true is only good for finishing sign-in (see mfaPending()).
 */
export async function signAccessToken(user: { id: string; email?: string | null }, sessionId: string, opts: { aal?: "aal1" | "aal2"; mfa?: boolean } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const aal = opts.aal ?? "aal1";
  return new SignJWT({ role: "authenticated", email: user.email ?? undefined, session_id: sessionId, aal, amr: [{ method: aal === "aal2" ? "totp" : "password", timestamp: now }], mfa: !!opts.mfa })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setAudience("authenticated")
    .setIssuedAt(now)
    .setExpirationTime(now + config.accessTtlSec)
    .sign(key);
}

let serviceToken: { token: string; exp: number } | null = null;
/** Short-lived service_role token for server-side work through PostgREST (bypasses RLS like Supabase's service key). */
export async function getServiceToken() {
  const now = Math.floor(Date.now() / 1000);
  if (serviceToken && serviceToken.exp - now > 60) return serviceToken.token;
  const exp = now + 3600;
  const token = await new SignJWT({ role: "service_role" }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuedAt(now).setExpirationTime(exp).sign(key);
  serviceToken = { token, exp };
  return token;
}

export async function verifyToken(token: string): Promise<Claims | null> {
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return payload as unknown as Claims;
  } catch {
    return null;
  }
}

export async function signPayload(payload: Record<string, unknown>, ttlSec: number) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setIssuedAt(now).setExpirationTime(now + ttlSec).sign(key);
}
export async function verifyPayload<T>(token: string): Promise<T | null> {
  try { return (await jwtVerify(token, key, { algorithms: ["HS256"] })).payload as T; } catch { return null; }
}

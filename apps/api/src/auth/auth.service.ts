import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { config } from "../config";
import { pool, sql } from "../common/db";
import { signAccessToken } from "../common/jwt";
import { currentStep, newSecret, otpauthUri, verifyCode } from "./totp";
import QRCode from "qrcode";

export class AuthError extends Error { constructor(msg: string, public status = 400, public code = "auth_error") { super(msg); } }

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const norm = (e: string) => e.trim().toLowerCase();

export type Aal = "aal1" | "aal2";
export type Factor = { id: string; friendly_name: string | null; factor_type: "totp"; status: "verified" | "unverified"; created_at: string; updated_at: string };
const toFactor = (r: any): Factor => ({ id: r.id, friendly_name: r.friendly_name, factor_type: "totp", status: r.status, created_at: r.created_at, updated_at: r.updated_at });
/** Minimum for new passwords. Existing (imported) passwords of any length still sign in. */
export const MIN_PASSWORD = 8;

export type AuthUser = {
  id: string; email: string | null; email_confirmed_at: string | null; created_at: string; last_sign_in_at: string | null;
  user_metadata: Record<string, unknown>; app_metadata: Record<string, unknown>; role: "authenticated"; aud: "authenticated";
};

function toUser(r: any): AuthUser {
  return {
    id: r.id, email: r.email, email_confirmed_at: r.email_confirmed_at, created_at: r.created_at, last_sign_in_at: r.last_sign_in_at,
    user_metadata: r.raw_user_meta_data ?? {}, app_metadata: { provider: "email", ...(r.raw_app_meta_data ?? {}) }, role: "authenticated", aud: "authenticated",
  };
}

/** Password auth compatible with the Supabase users exported from Lovable (bcrypt $2a$ hashes keep working). */
export const authService = {
  async getUser(id: string) {
    const r = await sql(`select * from auth.users where id=$1 and deleted_at is null`, [id]);
    return r.rows[0] ? toUser(r.rows[0]) : null;
  },

  async createUser(input: { email: string; password?: string; email_confirm?: boolean; user_metadata?: Record<string, unknown> }) {
    const email = norm(input.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new AuthError("Invalid email address", 400, "email_address_invalid");
    if (input.password != null && input.password.length < MIN_PASSWORD) throw new AuthError(`Password should be at least ${MIN_PASSWORD} characters`, 422, "weak_password");
    const exists = await sql(`select 1 from auth.users where lower(email)=$1`, [email]);
    if (exists.rowCount) throw new AuthError("User already registered", 422, "user_already_exists");
    const pw = input.password ? await bcrypt.hash(input.password, 10) : null;
    const confirmed = input.email_confirm ?? config.autoConfirmEmail;
    const c = await pool.connect();   // user + identity in one transaction
    try {
      await c.query("begin");
      const r = await c.query(
        `insert into auth.users (email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data)
         values ($1,$2,$3,$4,'{"provider":"email","providers":["email"]}') returning *`,
        [email, pw, confirmed ? new Date() : null, JSON.stringify(input.user_metadata ?? {})],
      );
      const u = r.rows[0];
      await c.query(`insert into auth.identities (user_id, provider, provider_id, identity_data) values ($1,'email',$2,$3)`, [u.id, String(u.id), JSON.stringify({ sub: u.id, email })]);
      await c.query("commit");
      return toUser(u);
    } catch (e) {
      await c.query("rollback").catch(() => undefined);
      throw e;
    } finally {
      c.release();
    }
  },

  async passwordLogin(email: string, password: string) {
    const r = await sql(`select * from auth.users where lower(email)=$1 and deleted_at is null`, [norm(email)]);
    const u = r.rows[0];
    if (!u || !u.encrypted_password || !(await bcrypt.compare(password, u.encrypted_password))) throw new AuthError("Invalid login credentials", 400, "invalid_credentials");
    if (u.banned_until && new Date(u.banned_until) > new Date()) throw new AuthError("User is banned", 403, "user_banned");
    if (!u.email_confirmed_at) throw new AuthError("Email not confirmed", 400, "email_not_confirmed");
    return toUser(u);
  },

  async hasVerifiedFactor(userId: string) {
    return !!(await sql(`select 1 from auth.mfa_factors where user_id=$1 and status='verified' limit 1`, [userId])).rowCount;
  },

  async createSession(user: AuthUser, meta: { ua?: string; ip?: string }, aal: Aal = "aal1", opts: { touchSignIn?: boolean } = {}) {
    const refresh = randomBytes(32).toString("hex");
    const r = await sql(
      `insert into auth.refresh_tokens (token_hash, user_id, expires_at, user_agent, ip, aal) values ($1,$2, now() + ($3 || ' days')::interval, $4, $5, $6) returning id`,
      [hash(refresh), user.id, String(config.refreshTtlDays), meta.ua ?? null, meta.ip ?? null, aal],
    );
    if (opts.touchSignIn !== false) await sql(`update auth.users set last_sign_in_at = now() where id=$1`, [user.id]);
    const access = await signAccessToken(user, String(r.rows[0].id), { aal, mfa: await this.hasVerifiedFactor(user.id) });
    return { access_token: access, refresh_token: refresh, expires_in: config.accessTtlSec, token_type: "bearer", user, session_id: String(r.rows[0].id), aal };
  },

  /** Rotates the refresh token (old one is revoked; reuse of a revoked token revokes the whole family). */
  async refresh(token: string, meta: { ua?: string; ip?: string }) {
    const r = await sql(`select * from auth.refresh_tokens where token_hash=$1`, [hash(token)]);
    const row = r.rows[0];
    if (!row) throw new AuthError("Invalid refresh token", 401, "refresh_token_not_found");
    if (new Date(row.expires_at) < new Date()) throw new AuthError("Session expired", 401, "session_expired");
    if (!row.revoked_at) {
      const claimed = await sql(`update auth.refresh_tokens set revoked_at = now(), replaced_at = now() where id=$1 and revoked_at is null`, [row.id]);
      if (claimed.rowCount) return this.renew(row, meta);
    }
    // Already swapped moments ago (two tabs refreshing at once): allow it, like Supabase's reuse interval.
    const st = (await sql(`select replaced_at is not null as swapped, replaced_at > now() - interval '15 seconds' as fresh from auth.refresh_tokens where id=$1`, [row.id])).rows[0];
    if (st?.fresh) return this.renew(row, meta);
    // Signed out (logout, password change): just refuse.
    if (!st?.swapped) throw new AuthError("Session ended", 401, "session_not_found");
    // A token that was swapped long ago is being reused: treat the session as stolen and sign it out everywhere.
    await sql(`update auth.refresh_tokens set revoked_at = now() where user_id=$1 and revoked_at is null`, [row.user_id]);
    throw new AuthError("Refresh token already used", 401, "refresh_token_already_used");
  },

  async renew(row: any, meta: { ua?: string; ip?: string }) {
    const user = await this.getUser(row.user_id);
    if (!user) throw new AuthError("User not found", 401, "user_not_found");
    return this.createSession(user, meta, (row.aal as Aal) ?? "aal1", { touchSignIn: false });
  },

  /** Signs the other devices out (keeps the session with id `keepSessionId`). */
  async revokeOtherSessions(userId: string, keepSessionId?: string) {
    await sql(`update auth.refresh_tokens set revoked_at = now() where user_id=$1 and revoked_at is null and ($2::bigint is null or id <> $2::bigint)`, [userId, keepSessionId ?? null]);
  },

  /** Re-issues tokens for an existing session at a new assurance level (after a two-step code, or after factors changed). */
  async upgradeSession(user: AuthUser, sessionId: string | undefined, aal: Aal, meta: { ua?: string; ip?: string }) {
    if (sessionId) await sql(`update auth.refresh_tokens set revoked_at = now(), replaced_at = now() where id=$1::bigint and user_id=$2 and revoked_at is null`, [sessionId, user.id]);
    return this.createSession(user, meta, aal, { touchSignIn: false });
  },

  // ---------- two-step sign-in (TOTP) ----------
  async listFactors(userId: string) {
    return (await sql(`select * from auth.mfa_factors where user_id=$1 order by created_at`, [userId])).rows.map(toFactor);
  },

  async enrollFactor(user: AuthUser, friendlyName?: string) {
    const count = (await sql(`select count(*)::int n from auth.mfa_factors where user_id=$1`, [user.id])).rows[0].n as number;
    if (count >= 10) throw new AuthError("Too many authenticators. Remove one first.", 422, "too_many_enrolled_mfa_factors");
    const secret = newSecret();
    const r = await sql(`insert into auth.mfa_factors (user_id, friendly_name, secret) values ($1,$2,$3) returning *`, [user.id, friendlyName ?? null, secret]);
    const uri = otpauthUri(secret, user.email ?? user.id);
    const qr_code = await QRCode.toDataURL(uri, { margin: 1, width: 240 });
    return { ...toFactor(r.rows[0]), type: "totp" as const, totp: { qr_code, secret, uri } };
  },

  /** Checks a code for one of the user's factors; marks it verified. Returns true on success. */
  async verifyFactor(userId: string, factorId: string, code: string) {
    const f = (await sql(`select * from auth.mfa_factors where id=$1 and user_id=$2`, [factorId, userId])).rows[0];
    if (!f) throw new AuthError("Authenticator not found", 404, "mfa_factor_not_found");
    const step = verifyCode(f.secret, code, f.last_used_step == null ? null : Number(f.last_used_step));
    if (step == null) throw new AuthError("Invalid TOTP code entered", 422, "mfa_verification_failed");
    // Conditional update: two requests racing with the same code can't both pass.
    const ok = await sql(
      `update auth.mfa_factors set status='verified', last_used_step=$3, updated_at=now() where id=$1 and user_id=$2 and (last_used_step is null or last_used_step < $3)`,
      [factorId, userId, step],
    );
    if (!ok.rowCount) throw new AuthError("Invalid TOTP code entered", 422, "mfa_verification_failed");
    return toFactor({ ...f, status: "verified" });
  },

  async unenrollFactor(userId: string, factorId: string) {
    const r = await sql(`delete from auth.mfa_factors where id=$1 and user_id=$2 returning id`, [factorId, userId]);
    if (!r.rowCount) throw new AuthError("Authenticator not found", 404, "mfa_factor_not_found");
    return { id: factorId };
  },

  stepNow: () => currentStep(),

  async revoke(token: string) {
    await sql(`update auth.refresh_tokens set revoked_at = now() where token_hash=$1 and revoked_at is null`, [hash(token)]);
  },

  async updateUser(id: string, patch: { email?: string; password?: string; data?: Record<string, unknown>; ban_duration?: string; email_confirm?: boolean }) {
    if (patch.password != null) {
      if (patch.password.length < MIN_PASSWORD) throw new AuthError(`Password should be at least ${MIN_PASSWORD} characters`, 422, "weak_password");
      await sql(`update auth.users set encrypted_password=$2, updated_at=now() where id=$1`, [id, await bcrypt.hash(patch.password, 10)]);
    }
    if (patch.email) await sql(`update auth.users set email=$2, updated_at=now() where id=$1`, [id, norm(patch.email)]);
    if (patch.data) await sql(`update auth.users set raw_user_meta_data = raw_user_meta_data || $2::jsonb, updated_at=now() where id=$1`, [id, JSON.stringify(patch.data)]);
    if (patch.email_confirm) await sql(`update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id=$1`, [id]);
    if (patch.ban_duration) await sql(`update auth.users set banned_until = case when $2='none' then null else now() + $2::interval end where id=$1`, [id, patch.ban_duration]);
    return this.getUser(id);
  },

  async deleteUser(id: string) {
    await sql(`delete from auth.users where id=$1`, [id]);
  },

  async listUsers(page = 1, perPage = 50) {
    const r = await sql(`select * from auth.users order by created_at limit $1 offset $2`, [perPage, (page - 1) * perPage]);
    return r.rows.map(toUser);
  },

  /** One-time token for magic-link sign-in or password recovery. Returns the raw token (send it by email). */
  async createOneTimeToken(email: string, purpose: "magiclink" | "recovery", ttlMin = 60) {
    const u = (await sql(`select id from auth.users where lower(email)=$1 and deleted_at is null`, [norm(email)])).rows[0];
    if (!u) return null;
    const raw = randomBytes(24).toString("hex");
    await sql(`insert into auth.one_time_tokens (user_id, purpose, token_hash, expires_at) values ($1,$2,$3, now() + ($4 || ' minutes')::interval)`, [u.id, purpose, hash(raw), String(ttlMin)]);
    return { userId: u.id as string, token: raw };
  },

  async consumeOneTimeToken(raw: string, purpose: "magiclink" | "recovery") {
    const r = await sql(
      `update auth.one_time_tokens set used_at = now() where token_hash=$1 and purpose=$2 and used_at is null and expires_at > now() returning user_id`,
      [hash(raw), purpose],
    );
    if (!r.rowCount) throw new AuthError("Link is invalid or has expired", 403, "otp_expired");
    await sql(`update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id=$1`, [r.rows[0].user_id]);
    return (await this.getUser(r.rows[0].user_id))!;
  },
};

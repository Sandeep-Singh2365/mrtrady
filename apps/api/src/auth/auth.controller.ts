import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, Res } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { signPayload, verifyPayload } from "../common/jwt";
import { sql } from "../common/db";
import type { Request, Response } from "express";
import { config } from "../config";
import { ACCESS_COOKIE, REFRESH_COOKIE, claimsFrom } from "../common/request-context";
import { AuthError, authService } from "./auth.service";
import { sendEmail } from "../common/email";
import { RULES, RateLimitError, clientIp, limit, resetLimit } from "../common/rate-limit";

const meta = (req: Request) => ({ ua: req.headers["user-agent"], ip: clientIp(req) });
const cookieBase = () => ({ httpOnly: true, sameSite: "lax" as const, secure: config.isProd, domain: config.cookieDomain });

function setSessionCookies(res: Response, s: { access_token: string; refresh_token: string }) {
  res.cookie(ACCESS_COOKIE, s.access_token, { ...cookieBase(), path: "/", maxAge: config.accessTtlSec * 1000 });
  res.cookie(REFRESH_COOKIE, s.refresh_token, { ...cookieBase(), path: "/api/auth", maxAge: config.refreshTtlDays * 86400_000 });
}
function clearSessionCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...cookieBase(), path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase(), path: "/api/auth" });
}
/** Web gets cookies; mobile (X-Client: mobile) gets tokens in the body. */
const publicSession = (req: Request, s: any) =>
  req.headers["x-client"] === "mobile" ? s : { user: s.user, expires_in: s.expires_in, expires_at: Math.floor(Date.now() / 1000) + s.expires_in };

function fail(res: Response, e: unknown) {
  if (e instanceof AuthError) return res.status(e.status).json({ error: e.message, code: e.code });
  if (e instanceof RateLimitError) { res.setHeader("Retry-After", String(e.retryAfterSec)); return res.status(429).json({ error: e.message, code: e.code }); }
  console.error(e);
  return res.status(500).json({ error: "Something went wrong" });
}

@Controller("api/auth")
export class AuthController {
  @Post("signup")
  @HttpCode(200)
  async signup(@Req() req: Request, @Res() res: Response, @Body() b: { email: string; password: string; data?: Record<string, unknown> }) {
    try {
      await limit([RULES.signupIp, clientIp(req)]);
      const user = await authService.createUser({ email: b.email, password: b.password, user_metadata: b.data });
      if (!user.email_confirmed_at) {
        const t = await authService.createOneTimeToken(user.email!, "magiclink", 24 * 60);
        if (t) await sendEmail(user.email!, "Confirm your Mr Trady account", `Confirm your email: ${config.publicAppUrl}/auth?confirm=${t.token}`);
        return res.json({ user, session: null });
      }
      const s = await authService.createSession(user, meta(req));
      setSessionCookies(res, s);
      return res.json({ user, session: publicSession(req, s) });
    } catch (e) { return fail(res, e); }
  }

  @Post("token")
  @HttpCode(200)
  async login(@Req() req: Request, @Res() res: Response, @Body() b: { email: string; password: string }) {
    try {
      const email = (b.email ?? "").trim().toLowerCase();
      await limit([RULES.loginIp, clientIp(req)], [RULES.loginEmail, email]);
      const user = await authService.passwordLogin(email, b.password ?? "");
      await resetLimit(RULES.loginEmail, email);
      const s = await authService.createSession(user, meta(req));
      setSessionCookies(res, s);
      return res.json({ user, session: publicSession(req, s) });
    } catch (e) { return fail(res, e); }
  }

  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res() res: Response, @Body() b: { refresh_token?: string }) {
    try {
      const token = b?.refresh_token ?? req.cookies?.[REFRESH_COOKIE];
      if (!token) throw new AuthError("No session", 401, "no_session");
      await limit([RULES.refreshIp, clientIp(req)]);
      const s = await authService.refresh(token, meta(req));
      setSessionCookies(res, s);
      return res.json({ user: s.user, session: publicSession(req, s) });
    } catch (e) { if (!(e instanceof RateLimitError)) clearSessionCookies(res); return fail(res, e); }
  }

  @Post("logout")
  @HttpCode(200)
  async logout(@Req() req: Request, @Res() res: Response) {
    const token = req.body?.refresh_token ?? req.cookies?.[REFRESH_COOKIE];
    if (token) await authService.revoke(token).catch(() => undefined);
    clearSessionCookies(res);
    return res.json({ ok: true });
  }

  @Get("user")
  async me(@Req() req: Request, @Res() res: Response) {
    const { claims } = await claimsFrom(req, { allowPartial: true });
    if (!claims?.sub) return res.status(401).json({ error: "Not signed in", code: "no_session" });
    const user = await authService.getUser(claims.sub);
    if (!user) return res.status(401).json({ error: "User not found", code: "user_not_found" });
    return res.json({ user, claims, expires_at: claims["exp"] });
  }

  @Put("user")
  async update(@Req() req: Request, @Res() res: Response, @Body() b: { email?: string; password?: string; data?: Record<string, unknown> }) {
    try {
      const { claims, mfaPending } = await claimsFrom(req, { allowPartial: true });
      if (!claims?.sub) throw new AuthError("Not signed in", 401, "no_session");
      if (mfaPending) throw new AuthError("Enter your two-step code to continue", 403, "mfa_required");
      if (b.password != null) await limit([RULES.passwordUser, claims.sub]);
      const user = await authService.updateUser(claims.sub, { email: b.email, password: b.password, data: b.data });
      // A new password signs every other device out (this one stays signed in).
      if (b.password != null) await authService.revokeOtherSessions(claims.sub, claims["session_id"] as string | undefined);
      return res.json({ user });
    } catch (e) { return fail(res, e); }
  }

  /** Magic link / confirmation / recovery link: exchanges the one-time token for a session. */
  @Post("verify")
  @HttpCode(200)
  async verify(@Req() req: Request, @Res() res: Response, @Body() b: { token_hash: string; type: "magiclink" | "recovery" | "signup" | "email" }) {
    try {
      await limit([RULES.verifyIp, clientIp(req)]);
      const purpose = b.type === "recovery" ? "recovery" : "magiclink";
      const user = await authService.consumeOneTimeToken(b.token_hash, purpose);
      const s = await authService.createSession(user, meta(req));
      setSessionCookies(res, s);
      return res.json({ user, session: publicSession(req, s) });
    } catch (e) { return fail(res, e); }
  }

  @Post("recover")
  @HttpCode(200)
  async recover(@Req() req: Request, @Res() res: Response, @Body() b: { email: string; redirect_to?: string }) {
    try {
      const email = (b.email ?? "").trim().toLowerCase();
      await limit([RULES.recoverIp, clientIp(req)], [RULES.recoverEmail, email]);
      const t = await authService.createOneTimeToken(email, "recovery", 60);
      if (t) await sendEmail(email, "Reset your Mr Trady password", `Reset your password: ${config.publicAppUrl}/auth?recovery=${t.token}`);
      return res.json({ ok: true });   // same answer whether or not the email exists
    } catch (e) { return fail(res, e); }
  }

  // ---------- two-step sign-in (authenticator app codes) ----------
  /** Assurance level of this session and the level the user can reach (Supabase getAuthenticatorAssuranceLevel). */
  @Get("aal")
  async aal(@Req() req: Request, @Res() res: Response) {
    const { claims } = await claimsFrom(req, { allowPartial: true });
    if (!claims?.sub) return res.status(401).json({ error: "Not signed in", code: "no_session" });
    const has = await authService.hasVerifiedFactor(claims.sub);
    const current = claims["aal"] === "aal2" ? "aal2" : "aal1";
    return res.json({ currentLevel: current, nextLevel: has ? "aal2" : current, currentAuthenticationMethods: claims["amr"] ?? [] });
  }

  @Get("factors")
  async factors(@Req() req: Request, @Res() res: Response) {
    const { claims } = await claimsFrom(req, { allowPartial: true });
    if (!claims?.sub) return res.status(401).json({ error: "Not signed in", code: "no_session" });
    return res.json({ factors: await authService.listFactors(claims.sub) });
  }

  @Post("factors")
  @HttpCode(200)
  async enroll(@Req() req: Request, @Res() res: Response, @Body() b: { friendly_name?: string }) {
    try {
      const { claims, mfaPending } = await claimsFrom(req, { allowPartial: true });
      if (!claims?.sub) throw new AuthError("Not signed in", 401, "no_session");
      if (mfaPending) throw new AuthError("Enter your two-step code to continue", 403, "mfa_required");
      const user = await authService.getUser(claims.sub);
      if (!user) throw new AuthError("User not found", 401, "user_not_found");
      return res.json(await authService.enrollFactor(user, b?.friendly_name));
    } catch (e) { return fail(res, e); }
  }

  /** Checks a code. Turns a new factor on, and lifts this session to aal2 (fresh cookies). */
  @Post("factors/:id/verify")
  @HttpCode(200)
  async verifyFactor(@Req() req: Request, @Res() res: Response, @Param("id") id: string, @Body() b: { code: string }) {
    try {
      const { claims } = await claimsFrom(req, { allowPartial: true });
      if (!claims?.sub) throw new AuthError("Not signed in", 401, "no_session");
      await limit([RULES.mfaUser, claims.sub]);
      await authService.verifyFactor(claims.sub, id, String(b?.code ?? ""));
      await resetLimit(RULES.mfaUser, claims.sub);
      const user = await authService.getUser(claims.sub);
      if (!user) throw new AuthError("User not found", 401, "user_not_found");
      const s = await authService.upgradeSession(user, claims["session_id"] as string | undefined, "aal2", meta(req));
      setSessionCookies(res, s);
      return res.json({ user, session: publicSession(req, s) });
    } catch (e) { return fail(res, e); }
  }

  /** Removes a factor. Removing a working authenticator needs a session that already passed a code (as Supabase). */
  @Delete("factors/:id")
  async unenroll(@Req() req: Request, @Res() res: Response, @Param("id") id: string) {
    try {
      const { claims } = await claimsFrom(req, { allowPartial: true });
      if (!claims?.sub) throw new AuthError("Not signed in", 401, "no_session");
      const f = (await authService.listFactors(claims.sub)).find((x) => x.id === id);
      if (!f) throw new AuthError("Authenticator not found", 404, "mfa_factor_not_found");
      if (f.status === "verified" && claims["aal"] !== "aal2") throw new AuthError("Enter a code from your authenticator first", 403, "insufficient_aal");
      await authService.unenrollFactor(claims.sub, id);
      // Fresh token so the "two-step is on" flag in it matches.
      const user = await authService.getUser(claims.sub);
      if (user) setSessionCookies(res, await authService.upgradeSession(user, claims["session_id"] as string | undefined, claims["aal"] === "aal2" ? "aal2" : "aal1", meta(req)));
      return res.json({ id });
    } catch (e) { return fail(res, e); }
  }

  // ---------- Google sign-in (replaces Lovable's OAuth broker) ----------
  @Get("oauth/google")
  async google(@Res() res: Response, @Query("redirect") redirect?: string) {
    const id = process.env["GOOGLE_CLIENT_ID"];
    const back = safeRedirect(redirect);
    if (!id) return res.redirect(`${config.publicAppUrl}/auth?oauth_error=${encodeURIComponent("Google sign-in isn't set up yet")}`);
    const state = await signPayload({ r: back, n: randomBytes(8).toString("hex") }, 600);
    res.cookie("mt_oauth", state, { ...cookieBase(), path: "/api/auth/oauth", maxAge: 600_000 });
    const q = new URLSearchParams({
      client_id: id, redirect_uri: `${config.publicAppUrl}/api/auth/oauth/google/callback`, response_type: "code",
      scope: "openid email profile", state, prompt: "select_account",
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
  }

  @Get("oauth/google/callback")
  async googleCallback(@Req() req: Request, @Res() res: Response, @Query("code") code?: string, @Query("state") state?: string) {
    const fail = (m: string) => res.redirect(`${config.publicAppUrl}/auth?oauth_error=${encodeURIComponent(m)}`);
    try {
      const st = state ? await verifyPayload<{ r: string }>(state) : null;
      if (!code || !st || req.cookies?.["mt_oauth"] !== state) return fail("Sign-in expired, please try again");
      res.clearCookie("mt_oauth", { ...cookieBase(), path: "/api/auth/oauth" });
      const t = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: process.env["GOOGLE_CLIENT_ID"]!, client_secret: process.env["GOOGLE_CLIENT_SECRET"] ?? "",
          redirect_uri: `${config.publicAppUrl}/api/auth/oauth/google/callback`, grant_type: "authorization_code" }),
      });
      if (!t.ok) return fail("Google sign-in failed");
      const { id_token } = (await t.json()) as { id_token: string };
      // Received directly from Google over TLS, so the payload can be read without re-verifying the signature.
      const p = JSON.parse(Buffer.from(id_token.split(".")[1]!, "base64url").toString()) as { sub: string; email?: string; email_verified?: boolean; name?: string; picture?: string };
      if (!p.email || !p.email_verified) return fail("Your Google account has no verified email");
      let userId = (await sql(`select user_id from auth.identities where provider='google' and provider_id=$1`, [p.sub])).rows[0]?.user_id as string | undefined;
      if (!userId) {
        const existing = (await sql(`select id from auth.users where lower(email)=lower($1)`, [p.email])).rows[0]?.id as string | undefined;
        userId = existing ?? (await authService.createUser({ email: p.email, email_confirm: true, user_metadata: { full_name: p.name ?? "", avatar_url: p.picture } })).id;
        await sql(`insert into auth.identities (user_id, provider, provider_id, identity_data) values ($1,'google',$2,$3) on conflict do nothing`, [userId, p.sub, JSON.stringify(p)]);
      }
      const user = await authService.getUser(userId);
      if (!user) return fail("Account not found");
      const s = await authService.createSession(user, meta(req));
      setSessionCookies(res, s);
      return res.redirect(st.r);
    } catch (e) {
      console.error("[oauth] google", e);
      return fail("Google sign-in failed");
    }
  }
}

/** Only redirect back to our own app. */
function safeRedirect(r?: string) {
  const base = config.publicAppUrl.replace(/\/$/, "");
  if (!r) return `${base}/auth?oauth=done`;
  if (r.startsWith("/") && !r.startsWith("//")) return base + r;
  return r.startsWith(base + "/") ? r : `${base}/auth?oauth=done`;
}

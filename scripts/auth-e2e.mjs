// Usage (repo root, API running):  node scripts/auth-e2e.mjs http://localhost:4000
// End-to-end: signup, login, two-step enroll/verify/gate/unenroll, password change, recovery, rate limits.
import { createHmac } from "node:crypto";
const B = process.argv[2] ?? "http://localhost:4000";
// Protected Vercel previews: set VERCEL_AUTOMATION_BYPASS_SECRET to pass deployment protection.
const BYPASS = process.env["VERCEL_AUTOMATION_BYPASS_SECRET"] ? { "x-vercel-protection-bypass": process.env["VERCEL_AUTOMATION_BYPASS_SECRET"] } : {};
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (s) => { let bits = 0, v = 0; const o = []; for (const c of s) { v = (v << 5) | A.indexOf(c); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(o); };
const totp = (secret, offset = 0) => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset)); const h = createHmac("sha1", b32(secret)).update(m).digest(); const o = h[19] & 15; return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, "0"); };
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok  ", m); } else { failN++; console.log("  FAIL", m); } };
class Jar { c = {}; set(res) { for (const v of res.headers.getSetCookie?.() ?? []) { const [kv] = v.split(";"); const [k, ...r] = kv.split("="); const val = r.join("="); if (!val || /Expires=Thu, 01 Jan 1970/i.test(v)) delete this.c[k]; else this.c[k] = val; } } get h() { return Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join("; "); } }
async function call(jar, method, path, body, ip = "10.0.0.1") {
  const r = await fetch(B + path, { method, headers: { ...BYPASS, "content-type": "application/json", "x-mt-client": "web", "x-real-ip": ip, cookie: jar?.h ?? "" }, body: body ? JSON.stringify(body) : undefined });
  jar?.set(r);
  return { s: r.status, j: await r.json().catch(() => ({})), r };
}
const email = `e2e${Date.now()}@example.com`;
const jar = new Jar();
console.log("signup + login");
ok((await call(jar, "POST", "/api/auth/signup", { email, password: "short" })).s === 422, "rejects 5-char password");
ok((await call(jar, "POST", "/api/auth/signup", { email, password: "correct-horse-1", data: { full_name: "E2E" } })).s === 200, "signup");
let r = await call(jar, "GET", "/api/auth/aal");
ok(r.j.currentLevel === "aal1" && r.j.nextLevel === "aal1", "aal1/aal1 without factor");
ok((await call(jar, "GET", "/api/data/profiles?select=id")).s === 200, "data works at aal1 without factor");

console.log("two-step: enroll");
r = await call(jar, "POST", "/api/auth/factors", { friendly_name: "Phone" });
ok(r.s === 200 && r.j.totp?.qr_code?.startsWith("data:image/png;base64,") && r.j.totp.secret.length >= 32, "enroll returns QR + secret");
const fid = r.j.id, secret = r.j.totp.secret;
ok((await call(jar, "POST", `/api/auth/factors/${fid}/verify`, { code: "000000" })).s === 422, "wrong code refused");
const c1 = totp(secret);
r = await call(jar, "POST", `/api/auth/factors/${fid}/verify`, { code: c1 });
ok(r.s === 200, "right code turns it on");
ok((await call(jar, "GET", "/api/auth/aal")).j.currentLevel === "aal2", "session now aal2");
ok((await call(jar, "GET", "/api/auth/factors")).j.factors?.[0]?.status === "verified", "factor verified");

console.log("two-step: sign in again");
const jar2 = new Jar();
r = await call(jar2, "POST", "/api/auth/token", { email, password: "correct-horse-1" });
ok(r.s === 200, "password ok");
r = await call(jar2, "GET", "/api/auth/aal");
ok(r.j.currentLevel === "aal1" && r.j.nextLevel === "aal2", "needs code (aal1 -> aal2)");
ok((await call(jar2, "GET", "/api/data/profiles?select=id")).s === 403, "data blocked until code");
ok((await call(jar2, "POST", "/api/fn/demo.startDemoSession", { data: null })).s === 403, "server functions blocked until code");
ok((await call(jar2, "PUT", "/api/auth/user", { password: "hijack-attempt-1" })).s === 403, "password change blocked until code");
ok((await call(jar2, "DELETE", `/api/auth/factors/${fid}`)).s === 403, "cannot remove factor at aal1");
ok((await call(jar2, "POST", `/api/auth/factors/${fid}/verify`, { code: c1 })).s === 422, "replayed code refused");
r = await call(jar2, "POST", "/api/auth/refresh", {});
ok(r.s === 200, "refresh at aal1 ok");
ok((await call(jar2, "GET", "/api/auth/aal")).j.currentLevel === "aal1", "refresh keeps aal1 (no free upgrade)");
await new Promise((res) => setTimeout(res, 30000 - (Date.now() % 30000) + 200));   // next 30 s step
r = await call(jar2, "POST", `/api/auth/factors/${fid}/verify`, { code: totp(secret) });
ok(r.s === 200, "new code accepted");
ok((await call(jar2, "GET", "/api/data/profiles?select=id")).s === 200, "data open at aal2");
r = await call(jar2, "POST", "/api/auth/refresh", {});
ok(r.s === 200 && (await call(jar2, "GET", "/api/auth/aal")).j.currentLevel === "aal2", "refresh keeps aal2");

console.log("password change");
ok((await call(jar2, "PUT", "/api/auth/user", { password: "short" })).s === 422, "short new password refused");
ok((await call(jar2, "PUT", "/api/auth/user", { password: "new-horse-battery-2" })).s === 200, "password changed");
ok((await call(jar2, "GET", "/api/auth/user")).s === 200, "this device still signed in");
ok((await call(jar, "POST", "/api/auth/refresh", {})).s === 401, "other device signed out");
ok((await call(jar2, "POST", "/api/auth/refresh", {})).s === 200, "this device can still refresh (no family wipe)");
ok((await call(new Jar(), "POST", "/api/auth/token", { email, password: "correct-horse-1" })).s === 400, "old password no longer works");

console.log("remove two-step");
ok((await call(jar2, "DELETE", `/api/auth/factors/${fid}`)).s === 200, "removed at aal2");
const jar3 = new Jar();
await call(jar3, "POST", "/api/auth/token", { email, password: "new-horse-battery-2" });
r = await call(jar3, "GET", "/api/auth/aal");
ok(r.j.nextLevel === "aal1" && (await call(jar3, "GET", "/api/data/profiles?select=id")).s === 200, "no code needed after removal");

console.log("recovery");
ok((await call(null, "POST", "/api/auth/recover", { email })).s === 200, "recover known email");
ok((await call(null, "POST", "/api/auth/recover", { email: "nobody@example.com" })).s === 200, "recover unknown email: same answer");

console.log("rate limits");
const victim = `rl${Date.now()}@example.com`;
let codes = [];
for (let i = 0; i < 12; i++) codes.push((await call(new Jar(), "POST", "/api/auth/token", { email: victim, password: "x" }, `10.9.${i}.1`)).s);
ok(codes.slice(0, 10).every((c) => c === 400) && codes.slice(10).every((c) => c === 429), `login per-email limit (10 then 429): ${codes.join(",")}`);
r = await call(new Jar(), "POST", "/api/auth/token", { email: victim, password: "x" }, "10.9.99.1");
ok(r.s === 429 && Number(r.r.headers.get("retry-after")) > 0 && /Too many attempts/.test(r.j.error), "429 has Retry-After + friendly message");
codes = [];
for (let i = 0; i < 5; i++) codes.push((await call(null, "POST", "/api/auth/recover", { email: victim }, `10.8.${i}.1`)).s);
ok(codes.join(",") === "200,200,200,429,429", `recover per-email limit (3/hour): ${codes.join(",")}`);
const j4 = new Jar(); await call(j4, "POST", "/api/auth/token", { email, password: "new-horse-battery-2" }, "10.7.0.1");
const f2 = (await call(j4, "POST", "/api/auth/factors", {})).j.id;
codes = [];
for (let i = 0; i < 12; i++) codes.push((await call(j4, "POST", `/api/auth/factors/${f2}/verify`, { code: String(100000 + i) })).s);
ok(codes.slice(0, 10).every((c) => c === 422) && codes.slice(10).every((c) => c === 429), `code guessing limited (10 / 15 min): ${codes.join(",")}`);
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);

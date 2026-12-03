#!/usr/bin/env node
// End-to-end smoke test against a running API (local or staging).
//   node scripts/smoke.mjs                      -> http://localhost:4000
//   node scripts/smoke.mjs https://staging.mrtrady.com
// Creates two throwaway businesses and checks: auth, RLS isolation, RPCs, embedding, storage, server functions.
const base = (process.argv[2] ?? "http://localhost:4000").replace(/\/$/, "");
let failures = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!cond) failures++; };

function session() {
  const jar = new Map();
  const req = async (path, init = {}) => {
    const headers = new Headers(init.headers);
    headers.set("x-mt-client", "smoke");
    if (process.env["VERCEL_AUTOMATION_BYPASS_SECRET"]) headers.set("x-vercel-protection-bypass", process.env["VERCEL_AUTOMATION_BYPASS_SECRET"]);
    if (jar.size) headers.set("cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "));
    const r = await fetch(base + path, { ...init, headers, redirect: "manual" });
    for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    const text = await r.text();
    let body; try { body = JSON.parse(text); } catch { body = text; }
    return { status: r.status, body, headers: r.headers };
  };
  const json = (path, method, data, headers = {}) => req(path, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(data) });
  return { req, json };
}

const stamp = Date.now();
const a = session(), b = session();
const health = await a.req("/api/health");
ok("health", health.status === 200 && health.body.status === "ok", JSON.stringify(health.body));

for (const [s, who] of [[a, "a"], [b, "b"]]) {
  const r = await s.json("/api/auth/signup", "POST", { email: `smoke-${who}-${stamp}@example.com`, password: "Password123!", data: { full_name: `Smoke ${who}` } });
  ok(`signup ${who}`, r.status === 200 && !!r.body.user?.id, r.status !== 200 ? JSON.stringify(r.body) : "");
  const org = await s.json("/api/data/rpc/create_organization", "POST", { _name: `Smoke ${who} ${stamp}`, _trade: "pest_control", _country: "AU" });
  ok(`create_organization ${who}`, org.status === 200, org.status !== 200 ? JSON.stringify(org.body) : "");
}

const c = await a.json("/api/data/rpc/create_client_with_site", "POST", { _client: { name: "Jane Smith", email: "jane@example.com" }, _site_address: "1 Test St, Ipswich QLD" });
ok("create_client_with_site (a)", c.status === 200, c.status !== 200 ? JSON.stringify(c.body) : "");
const listA = await a.req("/api/data/clients?select=id,name,client_sites(address)");
ok("a sees own client with embedded site", listA.status === 200 && listA.body.length === 1 && listA.body[0].client_sites?.length === 1, JSON.stringify(listA.body).slice(0, 120));
const listB = await b.req("/api/data/clients?select=id");
ok("b cannot see a's client (RLS)", listB.status === 200 && listB.body.length === 0);
const anon = await session().req("/api/data/clients?select=id");
ok("anonymous sees nothing", anon.status === 200 && anon.body.length === 0);
const count = await a.req("/api/data/clients?select=id", { method: "HEAD", headers: { prefer: "count=exact" } });
ok("exact count header", /\/1$/.test(count.headers.get("content-range") ?? ""), count.headers.get("content-range") ?? "");

// storage: path must start with the org id (storage_path_allowed)
const org = await a.req("/api/data/rpc/current_org_id");
const orgId = typeof org.body === "string" ? org.body : org.body?.[0]?.active_org_id ?? org.body;
ok("current org set", !!orgId);
const path = `${orgId}/smoke/${stamp}.txt`;
const up = await a.req(`/api/storage/object/job-files/${path}`, { method: "POST", headers: { "content-type": "text/plain" }, body: "hello" });
ok("upload to own org folder", up.status === 200, up.status !== 200 ? JSON.stringify(up.body) : "");
const upB = await b.req(`/api/storage/object/job-files/${orgId}/smoke/evil-${stamp}.txt`, { method: "POST", headers: { "content-type": "text/plain" }, body: "x" });
ok("b cannot upload into a's folder", upB.status === 403 || upB.status === 400, String(upB.status));
const sign = await a.json(`/api/storage/object/sign/job-files/${path}`, "POST", { expiresIn: 60 });
ok("signed url", sign.status === 200 && !!sign.body.signedURL);
const dl = sign.body.signedURL ? await session().req(sign.body.signedURL) : { status: 0, body: "" };
ok("download via signed url", dl.status === 200 && dl.body === "hello");
const signB = await b.json(`/api/storage/object/sign/job-files/${path}`, "POST", { expiresIn: 60 });
ok("b cannot sign a's file", signB.status === 404);

// server function (ported 1:1): unauthenticated call must be rejected
const fnAnon = await session().json("/api/fn/account.deleteMyAccount", "POST", { data: {} });
ok("server fn requires auth", fnAnon.status === 401, String(fnAnon.status));

const csrf = await fetch(base + "/api/data/rpc/create_organization", { method: "POST", headers: { "content-type": "application/json", ...(process.env["VERCEL_AUTOMATION_BYPASS_SECRET"] ? { "x-vercel-protection-bypass": process.env["VERCEL_AUTOMATION_BYPASS_SECRET"] } : {}) }, body: "{}" });
ok("POST without x-mt-client header is refused (CSRF)", csrf.status === 403, String(csrf.status));

const out = await a.req("/api/auth/logout", { method: "POST" });
ok("logout", out.status === 200);
const after = await a.req("/api/auth/user");
ok("session cleared", after.status === 401);

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);

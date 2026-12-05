#!/usr/bin/env node
// End-to-end smoke test against a running API (local or staging).
//   node scripts/smoke.mjs                      -> http://localhost:4000
//   node scripts/smoke.mjs https://staging.mrtrady.com
// Creates two throwaway businesses and checks: auth, row-level isolation through the API operations, storage,
// procedures, access rules and CSRF.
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
  /** Calls an API operation: POST /api/rpc/<id> with positional arguments. */
  const rpc = async (id, ...args) => { const r = await json(`/api/rpc/${id}`, "POST", { args }); return { ...r, result: r.body?.result }; };
  return { req, json, rpc };
}

const stamp = Date.now();
const a = session(), b = session();
const health = await a.req("/api/health");
ok("health", health.status === 200 && health.body.status === "ok", JSON.stringify(health.body));

for (const [s, who] of [[a, "a"], [b, "b"]]) {
  const r = await s.json("/api/auth/signup", "POST", { email: `smoke-${who}-${stamp}@example.com`, password: "Password123!", data: { full_name: `Smoke ${who}` } });
  ok(`signup ${who}`, r.status === 200 && !!r.body.user?.id, r.status !== 200 ? JSON.stringify(r.body) : "");
  const org = await s.rpc("core.createOrganization", { name: `Smoke ${who} ${stamp}`, trade: "pest_control", country: "AU", abn: "" });
  ok(`create organization ${who}`, org.status === 200 && !org.result?.error, org.status !== 200 ? JSON.stringify(org.body) : JSON.stringify(org.result?.error ?? ""));
}

const c = await a.rpc("clients.quickCreate", { name: "Jane Smith", phone: "", address: "1 Test St, Ipswich QLD" });
ok("create client with site (a)", c.status === 200 && !!c.result?.id, c.status !== 200 ? JSON.stringify(c.body) : "");
const detail = await a.rpc("account.clientDetail", c.result?.id);
ok("a sees own client with embedded site", detail.status === 200 && detail.result?.client?.client_sites?.length === 1, JSON.stringify(detail.body).slice(0, 120));
const listA = await a.rpc("clients.search", "");
ok("a's client list has 1 client", listA.status === 200 && listA.result?.length === 1, JSON.stringify(listA.body).slice(0, 120));
const listB = await b.rpc("clients.search", "");
ok("b cannot see a's client (RLS)", listB.status === 200 && listB.result?.length === 0, JSON.stringify(listB.body).slice(0, 120));
const detailB = await b.rpc("account.clientDetail", c.result?.id);
ok("b cannot open a's client (RLS)", detailB.status === 400, String(detailB.status));
const anon = await session().rpc("clients.search", "");
ok("signed-out caller is refused", anon.status === 401, String(anon.status));
const unknown = await a.rpc("clients.noSuchMethod");
ok("unknown operation -> 404", unknown.status === 404, String(unknown.status));
const pub = await session().rpc("publicPlans.list");
ok("public operation works signed out", pub.status === 200 && Array.isArray(pub.result), String(pub.status));
const dataRoute = await a.req("/api/data/clients?select=id");
ok("generic data route is closed", dataRoute.status === 404, String(dataRoute.status));

// storage: path must start with the org id (storage_path_allowed)
const me = await a.rpc("workspace.me");
const orgId = me.result?.orgId;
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

// stored files are served from our origin: an SVG (which can carry scripts) must come back with a no-script policy
const svgPath = `${orgId}/smoke/${stamp}.svg`;
await a.req(`/api/storage/object/job-files/${svgPath}`, { method: "POST", headers: { "content-type": "image/svg+xml" }, body: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' });
const svg = await a.req(`/api/storage/object/authenticated/job-files/${svgPath}`);
ok("svg files cannot run scripts", svg.status === 200 && /sandbox/.test(svg.headers.get("content-security-policy") ?? ""), String(svg.headers.get("content-security-policy")));
const rpcHdr = await a.rpc("workspace.me");
ok("data responses are not cacheable", rpcHdr.headers?.get("cache-control") === "no-store", String(rpcHdr.headers?.get("cache-control")));

// procedures: signed-in only ones refuse signed-out callers
const fnAnon = await session().rpc("account.deleteMyAccount", { confirm: "" });
ok("procedure requires sign-in", fnAnon.status === 401, String(fnAnon.status));

const csrf = await fetch(base + "/api/rpc/core.createOrganization", { method: "POST", headers: { "content-type": "application/json", ...(process.env["VERCEL_AUTOMATION_BYPASS_SECRET"] ? { "x-vercel-protection-bypass": process.env["VERCEL_AUTOMATION_BYPASS_SECRET"] } : {}) }, body: '{"args":[]}' });
ok("POST without x-mt-client header is refused (CSRF)", csrf.status === 403, String(csrf.status));

const out = await a.req("/api/auth/logout", { method: "POST" });
ok("logout", out.status === 200);
const after = await a.req("/api/auth/user");
ok("session cleared", after.status === 401);

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);

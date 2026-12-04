#!/usr/bin/env node
// One-off codemod (repo root): retires the TanStack-Start-style server code in apps/api/src/app.
//   app/lib/<x>.functions.ts       -> modules/<x>/<x>.procedures.ts   createServerFn chains -> procedure({ access, input }, handler)
//   app/lib/demo-*.server.ts       -> modules/demo/demo-*.ts
//   app/lib/<x>.server.ts          -> integrations/<x>.ts             outside services (payments, Paddle, push, ...)
//   app/routes/api/public/**.ts    -> webhooks/<name>.ts              createFileRoute -> webhook(path, handlers)
// Imports are rewritten; `context.supabase` -> `context.db`, `supabaseAdmin` -> `adminDb`, `getRequest` -> `currentRequest`.
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";

const SRC = "apps/api/src";
const moves = new Map();   // old absolute-ish path (no ext) -> new path (no ext)
const lib = path.join(SRC, "app/lib");
for (const f of fs.readdirSync(lib)) {
  const base = f.replace(/\.ts$/, "");
  if (f.endsWith(".functions.ts")) { const n = base.replace(/\.functions$/, ""); moves.set(path.join(lib, base), path.join(SRC, "modules", n, `${n}.procedures`)); }
  else if (f.startsWith("demo-") && f.endsWith(".server.ts")) moves.set(path.join(lib, base), path.join(SRC, "modules/demo", base.replace(/\.server$/, "")));
  else if (f.endsWith(".server.ts")) moves.set(path.join(lib, base), path.join(SRC, "integrations", base.replace(/\.server$/, "")));
  else throw new Error("Unexpected file " + f);
}
const walk = (d) => fs.readdirSync(d).flatMap((f) => (fs.statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : [path.join(d, f)]));
const routeFiles = walk(path.join(SRC, "app/routes"));
for (const f of routeFiles) {
  const rel = path.relative(path.join(SRC, "app/routes/api/public"), f).replace(/\.ts$/, "").replace(/\$/g, "").replace(/[\\/]/g, "-");
  moves.set(f.replace(/\.ts$/, ""), path.join(SRC, "webhooks", rel));
}

const relImport = (from, toNoExt) => { let r = path.relative(path.dirname(from), toNoExt).replace(/\\/g, "/"); if (!r.startsWith(".")) r = "./" + r; return r; };

function rewriteSpecifier(spec, fromOld, toNew) {
  if (spec === "@tanstack/react-start") return null;
  if (spec === "@/integrations/supabase/auth-middleware") return null;
  if (spec === "@tanstack/react-router") return null;
  if (spec === "@tanstack/react-start/server" || spec === "@/integrations/supabase/request") return relImport(toNew, path.join(SRC, "common/request-context"));
  if (spec === "@/integrations/supabase/client.server") return relImport(toNew, path.join(SRC, "data-access/rest-client"));
  if (spec === "@/integrations/supabase/cron-auth") return relImport(toNew, path.join(SRC, "scheduler/cron-auth"));
  if (spec === "@supabase/supabase-js") return relImport(toNew, path.join(SRC, "data-access/rest-client"));
  let target = null;
  if (spec.startsWith("@/lib/")) target = path.join(lib, spec.slice(6));
  else if (spec.startsWith(".")) target = path.join(path.dirname(fromOld), spec);
  if (target && moves.has(target)) return relImport(toNew, moves.get(target));
  return spec;
}

function transformProcedures(sf, text) {
  // createServerFn({...})[.middleware([requireSupabaseAuth])][.inputValidator(V)|.validator(V)].handler(H)
  const edits = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "handler") {
      let chain = node.expression.expression; let validator = null; let auth = false; let ok = false;
      while (ts.isCallExpression(chain)) {
        const callee = chain.expression;
        if (ts.isIdentifier(callee) && callee.text === "createServerFn") { ok = true; break; }
        if (ts.isPropertyAccessExpression(callee)) {
          const m = callee.name.text;
          if (m === "inputValidator" || m === "validator") validator = chain.arguments[0];
          else if (m === "middleware") { const t = chain.arguments[0].getText(sf); if (/requireSupabaseAuth/.test(t)) auth = true; else throw new Error("Unknown middleware " + t); }
          else throw new Error("Unknown chain step " + m);
          chain = callee.expression;
        } else break;
      }
      if (!ok) { ts.forEachChild(node, visit); return; }
      const h = node.arguments[0];
      const opts = `{ access: "${auth ? "user" : "public"}"${validator ? `, input: ${validator.getText(sf)}` : ""} }`;
      edits.push([node.getStart(sf), node.getEnd(), `procedure(${opts}, ${h.getText(sf)})`]);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  let out = text;
  for (const [s, e, t] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + t + out.slice(e);
  return { out, count: edits.length };
}

function transformRoute(sf, text) {
  // export const Route = createFileRoute("/api/x")({ server: { handlers: {...} } })  ->  export const webhook = defineWebhook("/api/x", {...})
  const edits = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isCallExpression(node.expression) && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === "createFileRoute") {
      const p = node.expression.arguments[0].getText(sf);
      const obj = node.arguments[0];
      const server = obj.properties.find((x) => x.name?.getText(sf) === "server");
      const handlers = server.initializer.properties.find((x) => x.name?.getText(sf) === "handlers");
      edits.push([node.getStart(sf), node.getEnd(), `defineWebhook(${p}, ${handlers.initializer.getText(sf)})`]);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  let out = text;
  for (const [s, e, t] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + t + out.slice(e);
  return out.replace(/export const Route = defineWebhook/, "export const webhook = defineWebhook");
}

let procCount = 0;
for (const [fromNoExt, toNoExt] of moves) {
  const from = fromNoExt + ".ts", to = toNoExt + ".ts";
  let text = fs.readFileSync(from, "utf8");
  const isProc = to.endsWith(".procedures.ts"), isRoute = from.includes(path.join("app", "routes"));
  // static and dynamic import specifiers
  text = text.replace(/(from\s+|import\()"([^"]+)"/g, (m, pre, spec) => {
    const r = rewriteSpecifier(spec, from, to);
    return r === null ? `${pre}"__DROP__"` : `${pre}"${r}"`;
  });
  text = text.split("\n").filter((l) => !/"__DROP__"/.test(l)).join("\n");
  if (isProc) {
    const sf = ts.createSourceFile(to, text, ts.ScriptTarget.Latest, true);
    const r = transformProcedures(sf, text); text = r.out; procCount += r.count;
    text = `import { procedure } from "${relImport(to, path.join(SRC, "rpc/procedure"))}";\n` + text;
    text = text.replace(/\bcontext\.supabase\b/g, "context.db").replace(/context: \{ supabase: any; userId: string \}/g, "context: { db: any; userId: string }");
  }
  if (isRoute) {
    const sf = ts.createSourceFile(to, text, ts.ScriptTarget.Latest, true);
    text = transformRoute(sf, text);
    text = `import { defineWebhook } from "./webhook";\n` + text;
  }
  text = text.replace(/\bsupabaseAdmin\b/g, "adminDb").replace(/\bgetRequest\b/g, "currentRequest").replace(/\bSupabaseClient\b/g, "RestClient");
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, text);
  fs.unlinkSync(from);
  console.log(`${path.relative(SRC, from)} -> ${path.relative(SRC, to)}`);
}
console.log(`converted ${procCount} procedures`);

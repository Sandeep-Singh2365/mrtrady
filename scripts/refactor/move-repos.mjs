#!/usr/bin/env node
// One-off codemod: moves browser repositories (apps/web/src/lib/repos/<name>.ts) to the API.
//   - query methods            -> apps/api/src/modules/<name>/<name>.repository.ts (unchanged bodies, `supabase` -> `db`)
//   - exported types/constants -> packages/domain/src/<name>.ts (one copy, used by both)
//   - browser file             -> typed stub calling POST /api/rpc/<namespace>.<method>
//   - methods that use auth/storage stay in the browser (auth / files clients)
// Usage (repo root): node scripts/refactor/move-repos.mjs <name> [<name>...]
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";

const WEB = "apps/web/src/lib/repos";
const API = "apps/api/src/modules";
const DOMAIN = "packages/domain/src";
const report = [];

const BROWSER_ONLY = /\bsupabase\.(storage|auth\.(mfa|signOut|signIn|signUp|updateUser|resetPassword|verifyOtp|getSession|onAuthStateChange|refreshSession))/;

function importMapApi(spec, names) {
  if (spec === "@/integrations/supabase/client") return null;
  if (spec === "@/lib/data") return { spec: "@mrtrady/domain/results", workspace: true };
  if (spec.startsWith("@/lib/repos/")) { const n = spec.slice("@/lib/repos/".length); return { spec: `../${n}/${n}.repository`, sibling: n }; }
  if (spec.startsWith("@/lib/")) return { spec, manual: true };
  return { spec };
}

for (const name of process.argv.slice(2)) {
  const file = path.join(WEB, `${name}.ts`);
  const text = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const imports = [], repos = [], shared = [], privateStmts = [];
  for (const st of sf.statements) {
    const t = st.getFullText(sf);
    if (ts.isImportDeclaration(st)) { imports.push(st); continue; }
    const exported = st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (exported && ts.isVariableStatement(st) && st.declarationList.declarations.length === 1) {
      const d = st.declarationList.declarations[0];
      const nm = d.name.getText(sf);
      if (d.initializer && ts.isObjectLiteralExpression(d.initializer) && (nm.endsWith("Repo") || nm === "workflows")) { repos.push({ st, d, nm }); continue; }
    }
    if (exported) { shared.push(st); continue; }
    privateStmts.push(st);
  }
  const usesDb = (n) => /\bsupabase\b/.test(n.getText(sf));
  const declNames = (s) => ts.isVariableStatement(s) ? s.declarationList.declarations.map((d) => d.name.getText(sf)) : s.name ? [s.name.getText(sf)] : [];
  const mentions = (stmts, n) => stmts.some((x) => new RegExp(`\\b${n}\\b`).test(x.getText(sf)));
  // Private helpers: database helpers stay with the repositories; pure helpers needed by shared code move to
  // the domain file (exported), other pure helpers stay with the repositories.
  const privDb = privateStmts.filter((s) => usesDb(s) || !declNames(s).some((n) => mentions(shared, n)));
  const privPure = privateStmts.filter((s) => !privDb.includes(s));
  if (shared.some(usesDb)) report.push(`${name}: exported non-repository code uses the database -> move by hand: ${shared.filter(usesDb).map((s) => s.getText(sf).slice(0, 60)).join(" | ")}`);

  // ---- split repo objects into server methods and browser-only methods ----
  const serverObjs = [], browserObjs = [];
  for (const r of repos) {
    const props = r.d.initializer.properties;
    const browser = props.filter((p) => BROWSER_ONLY.test(p.getText(sf)));
    const server = props.filter((p) => !browser.includes(p));
    if (server.length) serverObjs.push({ ...r, props: server });
    if (browser.length) browserObjs.push({ ...r, props: browser, onlyBrowser: !server.length });
  }

  const impText = (decl, specOverride) => {
    const clause = decl.importClause ? decl.importClause.getText(sf) : "";
    return `import ${clause} from "${specOverride}";`;
  };

  // ---- domain file ----
  const hasShared = shared.length > 0;
  if (hasShared) {
    const body = [...privPure.map((s) => "export " + s.getText(sf)), ...shared.map((s) => s.getFullText(sf).replace(/^\s*\n/, ""))].join("\n");
    const imps = imports.filter((d) => { const s = d.moduleSpecifier.text; return s.startsWith("@mrtrady/domain") || !s.startsWith("@/") || s === "@/lib/data"; })
      .map((d) => impText(d, d.moduleSpecifier.text === "@/lib/data" ? "./results" : d.moduleSpecifier.text.replace(/^@mrtrady\/domain\//, "./"))).join("\n");
    fs.writeFileSync(path.join(DOMAIN, `${name}.ts`), `// Shared ${name} types and rules (API repository + web app).\n${imps}\n\n${body.trim()}\n`);
  }

  // ---- API repository ----
  if (serverObjs.length) {
    const lines = [];
    for (const d of imports) {
      const spec = d.moduleSpecifier.text;
      const m = importMapApi(spec);
      if (!m) continue;
      if (m.manual) report.push(`${name}: API import needs a decision: ${d.getText(sf)}`);
      if (m.sibling) {
        const named = d.importClause?.namedBindings?.elements?.map((e) => e.getText(sf)) ?? [];
        const repoNames = named.filter((n) => /Repo$|^workflows$/.test(n.replace(/^type /, "")));
        const other = named.filter((n) => !repoNames.includes(n));
        if (repoNames.length) lines.push(`import { ${repoNames.join(", ")} } from "${m.spec}";`);
        if (other.length) lines.push(`import { ${other.join(", ")} } from "@mrtrady/domain/${m.sibling}";`);
        continue;
      }
      if (m.workspace) {
        // unwrap/fetchAll/allRows/JOB_SELECT -> domain; logActivity/orgPath -> workspace repository
        const named = d.importClause?.namedBindings?.elements?.map((e) => e.getText(sf)) ?? [];
        const dom = named.filter((n) => /^(type )?(unwrap|fetchAll|allRows|JOB_SELECT)\b/.test(n));
        const ws = named.filter((n) => !dom.includes(n));
        if (dom.length) lines.push(`import { ${dom.join(", ")} } from "@mrtrady/domain/results";`);
        if (ws.length) lines.push(`import { ${ws.join(", ")} } from "../workspace/workspace.repository";`);
        continue;
      }
      lines.push(impText(d, m.spec));
    }
    lines.push(`import { db } from "../../data-access/request-db";`);
    if (hasShared) {
      const names = shared.flatMap((s) => ts.isVariableStatement(s) ? s.declarationList.declarations.map((d) => d.name.getText(sf)) : s.name ? [s.name.getText(sf)] : []);
      const typeNames = shared.filter((s) => ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s)).map((s) => s.name.getText(sf));
      const valueNames = names.filter((n) => !typeNames.includes(n));
      const pureNames = privPure.flatMap(declNames).filter((n) => mentions([...serverObjs.map((o) => o.st), ...privDb], n));
      if (typeNames.length) lines.push(`import type { ${typeNames.join(", ")} } from "@mrtrady/domain/${name}";`);
      if (valueNames.length + pureNames.length) lines.push(`import { ${[...valueNames, ...pureNames].join(", ")} } from "@mrtrady/domain/${name}";`);
    }
    const header = (sf.statements[0] && ts.getLeadingCommentRanges(text, 0)?.map((c) => text.slice(c.pos, c.end)).join("\n")) || "";
    const objs = serverObjs.map((o) => {
      const lead = ts.getLeadingCommentRanges(text, o.st.getFullStart())?.map((c) => text.slice(c.pos, c.end)).join("\n") ?? "";
      const kind = o.st.declarationList.flags & ts.NodeFlags.Const ? "const" : "let";
      return `${lead ? lead + "\n" : ""}export ${kind} ${o.nm} = {\n${o.props.map((p) => p.getFullText(sf).replace(/^\n+/, "").replace(/^(?!\s)/, "  ")).join(",\n")},\n};`;
    }).join("\n\n");
    const priv = privDb.map((s) => s.getFullText(sf).trim()).join("\n\n");
    let out = `${header ? header + "\n" : ""}// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/${name}.ts\n${lines.join("\n")}\n\n${priv ? priv + "\n\n" : ""}${objs}\n`;
    out = out.replace(/\bsupabase\b/g, "db");
    fs.mkdirSync(path.join(API, name), { recursive: true });
    fs.writeFileSync(path.join(API, name, `${name}.repository.ts`), out);
  }

  // ---- web stub ----
  const w = [];
  w.push(`// ${name}: runs on the API (apps/api/src/modules/${name}/${name}.repository.ts); this file is the typed browser side.`);
  if (serverObjs.length) w.push(`import { remote } from "@/lib/api/rpc";`, `import type * as Server from "@/lib/api/contracts/modules/${name}/${name}.repository";`);
  if (browserObjs.length) {
    const all = browserObjs.map((o) => o.props.map((p) => p.getText(sf)).join("\n")).join("\n");
    if (/supabase\.auth/.test(all)) w.push(`import { auth } from "@/lib/api/auth";`);
    if (/supabase\.storage/.test(all)) w.push(`import { files } from "@/lib/api/files";`);
    for (const d of imports) { const s = d.moduleSpecifier.text; if (s !== "@/integrations/supabase/client" && d.importClause?.isTypeOnly) w.push(d.getText(sf)); }
  }
  if (hasShared) w.push(`export * from "@mrtrady/domain/${name}";`);
  w.push("");
  const browserText = (p) => p.getFullText(sf).replace(/^\n+/, "").replace(/\bsupabase\.auth\b/g, "auth").replace(/\bsupabase\.storage\b/g, "files");
  for (const r of repos) {
    const s = serverObjs.find((x) => x.nm === r.nm), b = browserObjs.find((x) => x.nm === r.nm);
    const ns = r.nm.replace(/Repo$/, "");
    if (s && !b) w.push(`export const ${r.nm} = remote<typeof Server.${r.nm}>("${ns}");`);
    else if (s && b) w.push(`export const ${r.nm} = remote<typeof Server.${r.nm}>("${ns}", {\n  // Browser-side: these use the session (auth) or upload files.\n${b.props.map(browserText).join(",\n")},\n});`);
    else w.push(`export const ${r.nm} = {\n${b.props.map(browserText).join(",\n")},\n};`);
  }
  fs.writeFileSync(file, w.join("\n") + "\n");
  console.log(`${name}: ${serverObjs.length} server objects (${serverObjs.reduce((n, o) => n + o.props.length, 0)} methods), ${browserObjs.reduce((n, o) => n + o.props.length, 0)} browser methods, shared ${shared.length}`);
}
if (report.length) console.log("\nNEEDS ATTENTION:\n" + report.join("\n"));

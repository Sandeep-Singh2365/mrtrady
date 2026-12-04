#!/usr/bin/env node
// One-off codemod (repo root): browser call sites of the old server functions ->
//   import ... from "@/lib/<x>.functions"  ->  "@/lib/procedures/<x>"
//   useServerFn(fn)                        ->  fn
//   fn({ data: input })                    ->  fn(input)        (fn() stays fn())
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";

const roots = ["apps/web/src", "apps/web/app"];
const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d).flatMap((f) => (fs.statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : [path.join(d, f)])) : []);
const files = roots.flatMap(walk).filter((f) => /\.tsx?$/.test(f) && !/lib[\\/](procedures|api[\\/]contracts|fn-types)[\\/]/.test(f) && !/\.functions\.ts$/.test(f));
const report = [];
let changed = 0, calls = 0;

for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  if (!/\.functions"|useServerFn/.test(text)) continue;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const procNames = new Set();
  const edits = [];
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st)) continue;
    const spec = st.moduleSpecifier.text;
    const m = /^@\/lib\/([\w-]+)\.functions$/.exec(spec);
    if (m) {
      edits.push([st.moduleSpecifier.getStart(sf), st.moduleSpecifier.getEnd(), `"@/lib/procedures/${m[1]}"`]);
      st.importClause?.namedBindings?.elements?.forEach((e) => procNames.add(e.name.text));
    }
    if (spec === "@/compat/server-fn") {
      const els = st.importClause?.namedBindings?.elements ?? [];
      const keep = els.filter((e) => e.name.text !== "useServerFn");
      if (!keep.length) edits.push([st.getFullStart(), st.getEnd(), ""]);
      else report.push(`${file}: keeps other imports from compat/server-fn: ${keep.map((e) => e.name.text)}`);
    }
  }
  // aliases: const send = useServerFn(sendOutbox)
  const visitAliases = (n) => {
    if (ts.isVariableDeclaration(n) && n.initializer && ts.isCallExpression(n.initializer) && ts.isIdentifier(n.initializer.expression) && n.initializer.expression.text === "useServerFn") {
      if (ts.isIdentifier(n.name)) procNames.add(n.name.text);
    }
    ts.forEachChild(n, visitAliases);
  };
  visitAliases(sf);
  const visit = (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
      const name = n.expression.text;
      if (name === "useServerFn" && n.arguments.length === 1) {
        edits.push([n.getStart(sf), n.getEnd(), n.arguments[0].getText(sf)]);
        return;
      }
      if (procNames.has(name)) {
        calls++;
        if (n.arguments.length === 1) {
          const a = n.arguments[0];
          if (ts.isObjectLiteralExpression(a) && a.properties.length === 1 && a.properties[0].name?.getText(sf) === "data") {
            const p = a.properties[0];
            const inner = ts.isShorthandPropertyAssignment(p) ? "data" : p.initializer.getText(sf);
            edits.push([a.getStart(sf), a.getEnd(), inner]);
          } else report.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}: unusual call ${n.getText(sf).slice(0, 80)}`);
        } else if (n.arguments.length > 1) report.push(`${file}: ${name} called with ${n.arguments.length} arguments`);
      }
    }
    // a procedure passed as a value (e.g. queryFn: getX) would receive the cache context, not { data }
    if (ts.isIdentifier(n) && procNames.has(n.text) && n.parent && !ts.isCallExpression(n.parent) && !ts.isImportSpecifier(n.parent) && !ts.isVariableDeclaration(n.parent) && !(ts.isCallExpression(n.parent.parent ?? {}) && n.parent.parent?.expression?.text === "useServerFn"))
      if (!(ts.isCallExpression(n.parent) && n.parent.expression === n)) report.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}: ${n.text} used as a value (${n.parent.getText(sf).slice(0, 60)})`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  let out = text;
  const sorted = edits.sort((a, b) => b[0] - a[0]);
  for (const [s, e, t] of sorted) out = out.slice(0, s) + t + out.slice(e);
  if (out !== text) { fs.writeFileSync(file, out); changed++; }
}
console.log(`files changed: ${changed}, procedure calls seen: ${calls}`);
if (report.length) console.log("CHECK:\n" + report.join("\n"));

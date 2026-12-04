#!/usr/bin/env node
// One-off: in API repositories, turns `name: (args) => db.from(...)...` into `name: async (args) => await db.from(...)...`
// (and non-async methods returning a query builder into async ones), so each method's type is the query *result*
// rather than the builder. Same behaviour for callers (the API awaits results); keeps generated types small.
import ts from "typescript";
import fs from "node:fs";
for (const file of process.argv.slice(2)) {
  const text = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const edits = [];
  const visitObj = (obj) => {
    for (const p of obj.properties) {
      let fn = null;
      if (ts.isPropertyAssignment(p) && p.initializer && (ts.isArrowFunction(p.initializer) || ts.isFunctionExpression(p.initializer))) fn = p.initializer;
      if (ts.isMethodDeclaration(p)) fn = p;
      if (!fn || fn.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)) continue;
      if (!/\bdb\b/.test(fn.body.getText(sf))) continue;
      const start = ts.isMethodDeclaration(fn) ? fn.name.getStart(sf) : fn.getStart(sf);
      edits.push([start, start, "async "]);
      if (ts.isArrowFunction(fn) && !ts.isBlock(fn.body)) {
        const b = fn.body; const bs = b.getStart(sf);
        if (ts.isConditionalExpression(b) || ts.isBinaryExpression(b)) { edits.push([bs, bs, "await ("], [b.getEnd(), b.getEnd(), ")"]); }
        else edits.push([bs, bs, "await "]);
      } else {
        const walk = (n) => {
          if (ts.isReturnStatement(n) && n.expression) {
            const x = n.expression, s = x.getStart(sf);
            if (ts.isConditionalExpression(x) || ts.isBinaryExpression(x)) edits.push([s, s, "await ("], [x.getEnd(), x.getEnd(), ")"]);
            else edits.push([s, s, "await "]);
          }
          if (!ts.isFunctionLike(n)) ts.forEachChild(n, walk);
        };
        ts.forEachChild(fn.body, walk);
      }
    }
  };
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    for (const d of st.declarationList.declarations) if (d.initializer && ts.isObjectLiteralExpression(d.initializer) && /Repo$|^workflows$/.test(d.name.getText(sf))) visitObj(d.initializer);
  }
  let out = text;
  for (const [s, e, t] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + t + out.slice(e);
  if (out !== text) { fs.writeFileSync(file, out); console.log(`${file}: ${edits.length} edits`); }
}

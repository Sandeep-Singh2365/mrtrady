import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
const root = process.argv[2];
const files = process.argv.slice(3);
const out = [];
for (const f of files) {
  const src = ts.createSourceFile(f, fs.readFileSync(path.join(root, f), "utf8"), ts.ScriptTarget.Latest, true);
  const items = [];
  for (const st of src.statements) {
    const exp = st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exp) continue;
    const text = st.getText(src);
    const db = /\bsupabase\b/.test(text);
    if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) {
      const isObj = d.initializer && ts.isObjectLiteralExpression(d.initializer);
      items.push({ name: d.name.getText(src), kind: isObj ? "object" : "const", db, methods: isObj ? d.initializer.properties.length : 0 });
    } else if (ts.isFunctionDeclaration(st)) items.push({ name: st.name?.getText(src), kind: "function", db });
    else if (ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st)) items.push({ name: st.name.getText(src), kind: "type", db: false });
    else items.push({ name: "?", kind: ts.SyntaxKind[st.kind], db });
  }
  out.push({ f, items });
}
for (const { f, items } of out) console.log(f.padEnd(28), items.map((i) => `${i.name}:${i.kind}${i.db ? "*" : ""}${i.methods ? "(" + i.methods + ")" : ""}`).join(" "));

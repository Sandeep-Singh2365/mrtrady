import ts from "typescript"; import fs from "node:fs";
let total = 0;
for (const file of process.argv.slice(2)) {
  const text = fs.readFileSync(file, "utf8"); const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const edits = [];
  const walk = (n) => {
    // (await X) ? A : B   ->  await (X ? A : B);   (await X) op Y -> await (X op Y)
    const fixTop = (outer, inner) => { const as = inner.getStart(sf); edits.push([as, as + 6, ""]); edits.push([outer.getStart(sf), outer.getStart(sf), "await ("]); edits.push([outer.getEnd(), outer.getEnd(), ")"]); };
    if (ts.isConditionalExpression(n) && ts.isAwaitExpression(n.condition) && n.condition.getText(sf).startsWith("await ")) fixTop(n, n.condition);
    else if (ts.isBinaryExpression(n) && ts.isAwaitExpression(n.left) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(n.operatorToken.kind)) fixTop(n, n.left);
    ts.forEachChild(n, walk);
  };
  walk(sf);
  let out = text;
  for (const [s, e, t] of edits.sort((a, b) => b[0] - a[0] || b[1] - a[1])) out = out.slice(0, s) + t + out.slice(e);
  if (out !== text) { fs.writeFileSync(file, out); total += edits.length / 3; console.log(file, edits.length / 3); }
}
console.log("fixed", total);

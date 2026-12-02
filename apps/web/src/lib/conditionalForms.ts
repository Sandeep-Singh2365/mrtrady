// Conditional form engine (pure, tested). A field can show only when another answer matches,
// and become required when a condition holds — e.g. "Gas leak = Yes" requires a photo and reading.
export type Cond = { field: string; equals?: string | boolean; notEmpty?: boolean };
export type Rules = { showIf?: Cond; required?: boolean; requiredIf?: Cond };
export type CField = { key: string; label: string; kind: "text" | "textarea" | "number" | "yesno" | "select" | "date" | "photo" | "check"; options?: string[]; rules?: Rules; hint?: string };
export type Answers = Record<string, unknown>;

function holds(c: Cond | undefined, a: Answers) {
  if (!c) return true;
  const v = a[c.field];
  if (c.notEmpty) return v != null && v !== "" && v !== false;
  if (c.equals === undefined) return true;
  return String(v ?? "") === String(c.equals);
}

export function isVisible(f: CField, a: Answers) { return holds(f.rules?.showIf, a); }
export function isRequired(f: CField, a: Answers) {
  if (!isVisible(f, a)) return false;
  return !!f.rules?.required || (!!f.rules?.requiredIf && holds(f.rules.requiredIf, a));
}
export function visibleFields(fields: CField[], a: Answers) { return fields.filter((f) => isVisible(f, a)); }
export function missingRequired(fields: CField[], a: Answers) {
  return fields.filter((f) => isRequired(f, a) && (a[f.key] == null || a[f.key] === "" || a[f.key] === false)).map((f) => f.label);
}
/** Drop answers to fields that are now hidden, so stale branches don't get saved. */
export function pruneHidden(fields: CField[], a: Answers): Answers {
  const keep = new Set(visibleFields(fields, a).map((f) => f.key));
  return Object.fromEntries(Object.entries(a).filter(([k]) => keep.has(k)));
}

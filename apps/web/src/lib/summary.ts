// Rule-based job summary + next steps (on-device "AI" Option A). Pure and tested.
export type SummaryInput = {
  title: string; client?: string | null; address?: string | null;
  minutes: number; materials: { description: string; qty: number }[];
  notes: string[]; forms: { kind: string; answers?: Record<string, unknown> }[];
  photos: number; chemicals: string[]; warrantyMonths?: number | null;
};
export type Summary = { text: string; nextSteps: string[] };

const has = (notes: string[], re: RegExp) => notes.some((n) => re.test(n));

export function jobSummary(i: SummaryInput, today = new Date()): Summary {
  const hrs = Math.round((i.minutes / 60) * 4) / 4;
  const parts = [`We attended ${i.address ?? "your property"} for "${i.title}".`];
  if (hrs > 0) parts.push(`Time on site: ${hrs} h.`);
  if (i.materials.length) parts.push(`Materials used: ${i.materials.map((m) => `${m.qty} × ${m.description}`).join(", ")}.`);
  if (i.chemicals.length) parts.push(`Products applied: ${i.chemicals.join(", ")}.`);
  const key = i.notes.filter((n) => n.trim().length > 10).slice(-3);
  if (key.length) parts.push(`Notes: ${key.join(" ")}`);
  if (i.photos) parts.push(`${i.photos} photo${i.photos === 1 ? "" : "s"} taken for your records.`);
  const next: string[] = [];
  if (has(i.notes, /\b(quote|replace|upgrade|recommend)/i)) next.push("Send a follow-up quote for the recommended work");
  if (has(i.notes, /\b(parts?|order(ed)?|awaiting)\b/i)) next.push("Order parts and book a return visit");
  if (has(i.notes, /\b(leak|unsafe|danger|hazard|isolat)/i)) next.push("Flag the safety issue to the client in writing");
  for (const f of i.forms) {
    const due = f.answers?.["next_inspection"];
    if (typeof due === "string" && due) next.push(`Book re-inspection on ${due}`);
    else if (/3660|4349|termite/i.test(f.kind)) { const d = new Date(today); d.setFullYear(d.getFullYear() + 1); next.push(`Book annual inspection around ${d.toISOString().slice(0, 10)}`); }
  }
  if (i.warrantyMonths) next.push(`Warranty reminder in ${i.warrantyMonths} months`);
  if (!next.length) next.push("Send the invoice and ask for a review");
  return { text: parts.join(" "), nextSteps: [...new Set(next)] };
}

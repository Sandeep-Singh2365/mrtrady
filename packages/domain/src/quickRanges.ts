import { addDays, startOfDay } from "date-fns";
// "Today / Tomorrow / This week …" quick filters for jobs, quotes, invoices (pure, tested).
export type When = "today" | "tomorrow" | "week" | "next_week" | "overdue" | "unscheduled";
export const WHEN_LABEL: Record<When, string> = { today: "Today", tomorrow: "Tomorrow", week: "This week", next_week: "Next week", overdue: "Overdue", unscheduled: "Unscheduled" };

// startOfDay/addDays keep the timezone of `d` (a plain Date = device time; a TZDate = that zone), so the API can
// compute the user's "today" from the timezone their device sends.
const day = (d: Date, add = 0) => startOfDay(addDays(d, add));
const monday = (d: Date) => day(d, -((d.getDay() + 6) % 7));

/** Half-open [from, to) window. Overdue = before today; Unscheduled = no date. */
export function whenRange(w: When, now = new Date()): { from?: Date; to?: Date; none?: boolean } {
  switch (w) {
    case "today": return { from: day(now), to: day(now, 1) };
    case "tomorrow": return { from: day(now, 1), to: day(now, 2) };
    case "week": return { from: monday(now), to: day(monday(now), 7) };
    case "next_week": return { from: day(monday(now), 7), to: day(monday(now), 14) };
    case "overdue": return { to: day(now) };
    case "unscheduled": return { none: true };
  }
}

export type Sort = { col: string; dir: "asc" | "desc" };
/** Click a heading: first ascending, then descending, then back to default. */
export function nextSort(cur: Sort | undefined, col: string): Sort | undefined {
  if (!cur || cur.col !== col) return { col, dir: "asc" };
  if (cur.dir === "asc") return { col, dir: "desc" };
  return undefined;
}
export const parseSort = (s?: string): Sort | undefined => { if (!s) return undefined; const [col, dir] = s.split(":"); return col ? { col, dir: dir === "desc" ? "desc" : "asc" } : undefined; };
export const sortParam = (s?: Sort) => (s ? `${s.col}:${s.dir}` : undefined);

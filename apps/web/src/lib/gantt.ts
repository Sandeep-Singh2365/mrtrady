// Date maths for the project Gantt chart. Dates are ISO yyyy-mm-dd strings.
export type Task = { id: string; start_date: string; end_date: string; depends_on: string[]; assignee?: string | null; milestone?: boolean };

const DAY = 864e5;
export const toDay = (iso: string) => Math.round(Date.parse(iso + "T00:00:00Z") / DAY);
export const fromDay = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => fromDay(toDay(iso) + n);
export const duration = (t: Pick<Task, "start_date" | "end_date">) => toDay(t.end_date) - toDay(t.start_date) + 1;

/** Move a task, then push any later tasks that depend on it so they start the day after it ends. Returns changed tasks. */
export function moveTask(tasks: Task[], id: string, start: string, end: string): Task[] {
  const map = new Map(tasks.map((t) => [t.id, { ...t }]));
  const changed = new Map<string, Task>();
  const first = map.get(id);
  if (!first) return [];
  first.start_date = start;
  first.end_date = end;
  changed.set(id, first);
  const queue = [id];
  let guard = 0;
  while (queue.length && guard++ < 10000) {
    const cur = map.get(queue.shift()!)!;
    for (const t of map.values()) {
      if (!t.depends_on.includes(cur.id)) continue;
      const earliest = toDay(cur.end_date) + 1;
      if (toDay(t.start_date) < earliest) {
        const len = duration(t);
        t.start_date = fromDay(earliest);
        t.end_date = fromDay(earliest + len - 1);
        changed.set(t.id, t);
        queue.push(t.id);
      }
    }
  }
  return [...changed.values()];
}

/** Longest chain of dependent tasks ending at the latest finish — the critical path. */
export function criticalPath(tasks: Task[]): string[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const memo = new Map<string, { len: number; path: string[] }>();
  const visit = (id: string, seen: Set<string>): { len: number; path: string[] } => {
    if (memo.has(id)) return memo.get(id)!;
    const t = byId.get(id)!;
    let best = { len: 0, path: [] as string[] };
    for (const d of t.depends_on) {
      if (!byId.has(d) || seen.has(d)) continue;
      const r = visit(d, new Set([...seen, id]));
      if (r.len > best.len) best = r;
    }
    const out = { len: best.len + duration(t), path: [...best.path, id] };
    memo.set(id, out);
    return out;
  };
  let best = { len: 0, path: [] as string[] };
  for (const t of tasks) {
    const r = visit(t.id, new Set());
    if (r.len > best.len) best = r;
  }
  return best.path;
}

/** Pairs of tasks given to the same person on overlapping days. */
export function clashes(tasks: Task[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < tasks.length; i++)
    for (let j = i + 1; j < tasks.length; j++) {
      const a = tasks[i]!, b = tasks[j]!;
      if (!a.assignee || a.assignee !== b.assignee) continue;
      if (toDay(a.start_date) <= toDay(b.end_date) && toDay(b.start_date) <= toDay(a.end_date)) out.push([a.id, b.id]);
    }
  return out;
}

/** Days late (positive) or early (negative) against the baseline finish. */
export function slip(t: { end_date: string; baseline_end?: string | null }) {
  return t.baseline_end ? toDay(t.end_date) - toDay(t.baseline_end) : 0;
}

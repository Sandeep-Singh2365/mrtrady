import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ClientPicker, JobPicker } from "@/components/ClientPicker";

const d = (x: Date) => format(x, "yyyy-MM-dd");

export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="space-y-2 rounded-lg border bg-card p-5"><h3 className="font-semibold">{title}</h3>{children}</div>;
}
export function KV({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={`flex justify-between text-sm ${strong ? "border-t pt-2 font-display text-lg font-bold" : ""}`}><span>{k}</span><span>{v}</span></div>;
}
export function Del({ onClick }: { onClick: () => void }) {
  return <button aria-label="Delete" onClick={onClick} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>;
}
export function Table({ head, rows, mobile = true }: { head: string[]; rows: React.ReactNode[][]; mobile?: boolean }) {
  return (
    <>
      {mobile && (
        <div className="space-y-2 sm:hidden">
          {rows.map((r, i) => (
            <dl key={i} className="space-y-2 rounded-lg border bg-card p-3 text-sm">
              {r.map((c, j) => (
                <div key={j} className="grid min-w-0 grid-cols-[minmax(0,6rem)_minmax(0,1fr)] gap-2">
                  <dt className="truncate text-xs text-muted-foreground">{head[j] || ""}</dt>
                  <dd className="min-w-0 break-words">{c}</dd>
                </div>
              ))}
            </dl>
          ))}
          {rows.length === 0 && <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">Nothing yet.</div>}
        </div>
      )}
      <div className={`${mobile ? "hidden sm:block " : ""}overflow-x-auto rounded-lg border bg-card`}>
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr>{head.map((h, i) => <th key={i} className="px-4 py-2">{h}</th>)}</tr></thead>
          <tbody className="divide-y">
            {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-4 py-2">{c}</td>)}</tr>)}
            {rows.length === 0 && <tr><td colSpan={head.length} className="p-6 text-center text-muted-foreground">Nothing yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
type Field<K extends string> = [K, string] | [K, string, string] | [K, string, [string, string][]];
/** Touch-keyboard hints: decimal keypad for money/numbers, phone pad, email keyboard. */
export function inputHints(type: string, name = ""): { inputMode?: "decimal" | "numeric" | "tel" | "email"; step?: string; autoComplete?: string } {
  if (type === "number") return { inputMode: "decimal", step: "0.01" };
  if (type === "tel" || /phone|mobile/i.test(name)) return { inputMode: "tel", autoComplete: "tel" };
  if (type === "email" || /email/i.test(name)) return { inputMode: "email", autoComplete: "email" };
  return {};
}

export function QuickAdd<K extends string>({ fields, onAdd }: { fields: Field<K>[]; onAdd: (row: Record<K, string | null>) => void }) {
  const empty = () => Object.fromEntries(fields.map(([k, , t]) => [k, t === "date" ? d(new Date()) : ""]));
  const [row, setRow] = useState<Record<string, string>>(empty);
  return (
    <form className="grid grid-cols-1 items-end gap-2 rounded-lg border bg-card p-3 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap" onSubmit={(e) => { e.preventDefault(); if (!row[fields[0]![0]]) { toast.error(`${fields[0]![1]} is required`); return; } onAdd(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v === "" ? null : v])) as Record<K, string | null>); setRow(empty()); }}>
      {fields.map(([k, label, t]) => (
        <label key={k} className="min-w-0 space-y-1 text-xs text-muted-foreground sm:w-40">
          {label}
          {t === "job" ? (
            <JobPicker value={row[k]} onChange={(id) => setRow({ ...row, [k]: id })} />
          ) : t === "client" ? (
            <ClientPicker value={row[k]} onChange={(id) => setRow({ ...row, [k]: id })} />
          ) : Array.isArray(t) ? (
            <select className="block h-10 w-full rounded-md border bg-background px-2 text-sm text-foreground" value={row[k]} onChange={(e) => setRow({ ...row, [k]: e.target.value })}>
              <option value="">—</option>{t.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ) : (
            <Input type={t ?? "text"} {...inputHints(t ?? "text", k)} className="h-10 w-full" value={row[k]} onChange={(e) => setRow({ ...row, [k]: e.target.value })} />
          )}
        </label>
      ))}
      <Button type="submit" className="h-10">Add</Button>
    </form>
  );
}

export function ShareLink({ path, label }: { path: string; label: string }) {
  const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  return (
    <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(url); toast.success(`${label} copied`); }}>
      Copy {label.toLowerCase()}
    </Button>
  );
}

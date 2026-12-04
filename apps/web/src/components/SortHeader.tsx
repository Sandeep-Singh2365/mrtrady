import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { Sort } from "@mrtrady/domain/quickRanges";

/** Clickable table heading: tap to sort ascending, again for descending, again to reset. */
export function SortHeader({ label, col, sort, onSort, className = "px-4 py-2" }: { label: string; col: string; sort: Sort | undefined; onSort: (col: string) => void; className?: string }) {
  const active = sort?.col === col;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className={`inline-flex items-center gap-1 uppercase ${active ? "text-foreground" : ""}`} onClick={() => onSort(col)}>
        {label}<Icon className="h-3 w-3" />
      </button>
    </th>
  );
}

/** Today / Tomorrow / This week … chips. */
export function WhenChips<T extends string>({ value, options, onChange }: { value: T | undefined; options: [T, string][]; onChange: (v: T | undefined) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto pb-1" role="group" aria-label="Date filter">
      <button type="button" aria-pressed={!value} onClick={() => onChange(undefined)} className={`min-h-9 shrink-0 rounded-full border px-3 text-sm ${!value ? "border-primary bg-primary text-primary-foreground" : "bg-background"}`}>Any time</button>
      {options.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(value === k ? undefined : k)} className={`min-h-9 shrink-0 rounded-full border px-3 text-sm ${value === k ? "border-primary bg-primary text-primary-foreground" : "bg-background"}`}>{l}</button>
      ))}
    </div>
  );
}

// Strategy registry for custom field types: each type knows how to edit and how to display its value.
// Adding a new field type means adding one entry here — no screen changes.
import type { ReactNode } from "react";

export type FieldDef = { key: string; options: string[] };
type EditProps = { def: FieldDef; value: unknown; onSave: (v: unknown) => void };
export type FieldTypeRenderer = { edit: (p: EditProps) => ReactNode; display: (v: unknown) => string };

const cls = "h-8 w-full rounded-md border bg-background px-2 text-sm";
const str = (v: unknown) => String(v ?? "");

const input = (type: string): FieldTypeRenderer => ({
  edit: ({ value, onSave }) => <input className={cls} type={type} defaultValue={str(value)} onBlur={(e) => e.target.value !== str(value) && onSave(e.target.value)} />,
  display: str,
});

export const FIELD_TYPES: Record<string, FieldTypeRenderer> = {
  text: input("text"),
  number: input("number"),
  date: input("date"),
  url: input("url"),
  phone: input("tel"),
  email: input("email"),
  checkbox: {
    edit: ({ value, onSave }) => <div><input type="checkbox" defaultChecked={!!value} onChange={(e) => onSave(e.target.checked)} /></div>,
    display: (v) => (v ? "Yes" : "No"),
  },
  select: {
    edit: ({ def, value, onSave }) => <select className={cls} defaultValue={str(value)} onChange={(e) => onSave(e.target.value)}><option value="">—</option>{def.options.map((o) => <option key={o}>{o}</option>)}</select>,
    display: str,
  },
  textarea: {
    edit: ({ value, onSave }) => <textarea className="w-full rounded-md border bg-background p-2 text-sm" rows={2} defaultValue={str(value)} onBlur={(e) => e.target.value !== str(value) && onSave(e.target.value)} />,
    display: str,
  },
};

export const fieldType = (t: string): FieldTypeRenderer => FIELD_TYPES[t] ?? FIELD_TYPES["text"]!;

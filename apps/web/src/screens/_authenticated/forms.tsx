import { accountRepo } from "@/lib/repos/account";
import { keys } from "@/lib/queryKeys";
import type { Rules } from "@/lib/conditionalForms";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { unwrap } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/forms")({
  head: () => ({ meta: [{ title: "Forms & checklists — Mr Trady" }] }),
  component: Forms,
});

export const FIELD_KINDS = [["checkbox", "Checkbox"], ["yesno", "Yes / No"], ["text", "Text"], ["number", "Number"]] as const;

function Forms() {
  const qc = useQueryClient();
  const { data: forms = [] } = useQuery({ queryKey: [keys.forms], queryFn: async () => unwrap(await accountRepo.forms()) });
  const [name, setName] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.forms] });

  async function create() {
    if (!name.trim()) return;
    const { error } = await accountRepo.createForm(name);
    if (error) toast.error(error.message); else { setName(""); refresh(); }
  }

  return (
    <>
      <PageHeader title="Forms & checklists" subtitle="Reusable checklists staff fill in on site." actions={
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); create(); }}>
          <Input placeholder="New form name, e.g. Safety check" value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit">Create</Button>
        </form>} />
      <div className="grid gap-4 p-6 md:grid-cols-2">
        {forms.length === 0 && <p className="text-muted-foreground">No forms yet.</p>}
        {forms.map((f) => <FormCard key={f.id} form={f} onChange={refresh} />)}
      </div>
    </>
  );
}

type BField = { id: string; label: string; kind: string; sort: number; rules?: unknown };

/** "Show only when … / Required" rules for one question (conditional forms). */
function RuleEditor({ field, others, onChange }: { field: BField; others: BField[]; onChange: () => void }) {
  const r = (field.rules ?? {}) as Rules;
  const save = async (next: Rules) => { const { error } = await accountRepo.setFieldRules(field.id, next); if (error) toast.error(error.message); else onChange(); };
  const src = others.find((o) => o.id === r.showIf?.field);
  const values = src?.kind === "checkbox" ? ["true", "false"] : ["Yes", "No"];
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
      <label className="flex items-center gap-1"><input type="checkbox" checked={!!r.required} onChange={(e) => save({ ...r, required: e.target.checked })} /> Required</label>
      <span className="text-muted-foreground">Show only when</span>
      <select aria-label="Show when question" className="h-7 rounded border bg-background px-1" value={r.showIf?.field ?? ""} onChange={(e) => save(e.target.value ? { ...r, showIf: { field: e.target.value, equals: "Yes" } } : { required: !!r.required })}>
        <option value="">always</option>{others.filter((o) => ["yesno", "checkbox"].includes(o.kind)).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      {r.showIf && <select aria-label="Equals" className="h-7 rounded border bg-background px-1" value={String(r.showIf.equals ?? "Yes")} onChange={(e) => save({ ...r, showIf: { field: r.showIf!.field, equals: e.target.value } })}>{values.map((v) => <option key={v} value={v}>{v === "true" ? "ticked" : v === "false" ? "not ticked" : v}</option>)}</select>}
    </div>
  );
}

function FormCard({ form, onChange }: { form: { id: string; name: string; form_fields: BField[] }; onChange: () => void }) {
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState("checkbox");
  const fields = [...form.form_fields].sort((a, b) => a.sort - b.sort);
  return (
    <div className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{form.name}</h3>
        <button aria-label="Delete form" className="text-muted-foreground hover:text-destructive" onClick={async () => { if (confirm("Delete this form?")) { await accountRepo.deleteForm(form.id); onChange(); } }}><Trash2 className="h-4 w-4" /></button>
      </div>
      <ul className="space-y-1 text-sm">
        {fields.map((f) => (
          <li key={f.id} className="rounded bg-muted px-3 py-1.5">
            <div className="flex items-center justify-between">
              <span>{f.label} <span className="text-xs text-muted-foreground">({f.kind})</span></span>
              <button aria-label="Remove field" onClick={async () => { await accountRepo.deleteFormField(f.id); onChange(); }}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            <RuleEditor field={f} others={fields.filter((o) => o.id !== f.id && o.sort < f.sort)} onChange={onChange} />
          </li>
        ))}
      </ul>
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!label.trim()) return; await accountRepo.addFormField(form.id, label, kind, fields.length); setLabel(""); onChange(); }}>
        <Input placeholder="Question" value={label} onChange={(e) => setLabel(e.target.value)} />
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
          {FIELD_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button type="submit" variant="outline">Add</Button>
      </form>
    </div>
  );
}

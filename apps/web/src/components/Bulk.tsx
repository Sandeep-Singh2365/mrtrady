import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/Modal";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import { useQueryClient } from "@tanstack/react-query";
import { keys } from "@/lib/queryKeys";
import { workflows } from "@/lib/repos/workflows";
import { rescheduleJob } from "@/lib/schedule";

type BulkTable = "jobs" | "clients" | "quotes" | "invoices";
type Row = { id: string; status?: string; scheduled_start?: string | null; scheduled_end?: string | null; assigned_to?: string | null };
type Choice = { value: string; label: string };

export function useSelection() {
  const [ids, setIds] = useState<string[]>([]);
  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => setIds((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]),
    setAll: (all: string[], checked: boolean) => setIds((old) => checked ? [...new Set([...old, ...all])] : old.filter((id) => !all.includes(id))),
    clear: () => setIds([]),
  };
}

export function SelectBox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <input aria-label={label} type="checkbox" className="h-4 w-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}

export function BulkBar({ table, rows, selection, queryKey, staff = [], statuses = [] }: {
  table: BulkTable; rows: Row[]; selection: ReturnType<typeof useSelection>; queryKey: string;
  staff?: { id: string; full_name: string | null }[]; statuses?: Choice[];
}) {
  const [action, setAction] = useState(""); const [value, setValue] = useState(""); const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  if (!selection.ids.length) return null;
  const selectedRows = rows.filter((r) => selection.ids.includes(r.id));
  return <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[calc(100vw-1rem)] flex-wrap items-center gap-2 rounded-full border bg-card px-4 py-2 shadow-lg">
    <span className="text-sm font-medium">{selection.ids.length} selected</span>
    <select aria-label="Bulk action" className="h-8 rounded-md border bg-background px-2 text-sm" value={action} onChange={(e) => { setAction(e.target.value); setValue(""); }}><option value="">Action…</option><option value="archive">Archive</option><option value="unarchive">Unarchive</option>{table !== "clients" && <option value="status">Change status</option>}{table === "jobs" && <option value="assign">Assign</option>}{table === "jobs" && <option value="move">Move to date</option>}<option value="add_tag">Add tag</option></select>
    {action === "status" && <select aria-label="New status" className="h-8 rounded-md border bg-background px-2 text-sm" value={value} onChange={(e) => setValue(e.target.value)}><option value="">Choose…</option>{statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>}
    {action === "assign" && <select aria-label="Assignee" className="h-8 rounded-md border bg-background px-2 text-sm" value={value} onChange={(e) => setValue(e.target.value)}><option value="">Unassigned</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>}
    {action === "move" && <Input type="date" aria-label="New date" className="h-8 w-40" value={value} onChange={(e) => setValue(e.target.value)} />}
    {action === "add_tag" && <Input className="h-8 w-28" placeholder="Tag" value={value} onChange={(e) => setValue(e.target.value)} />}
    <Button size="sm" disabled={!action || busy || (["status", "add_tag", "move"].includes(action) && !value.trim())} onClick={async () => {
      setBusy(true);
      try {
        if (action === "move") {
          let moved = 0;
          for (const r of rows.filter((x) => selection.ids.includes(x.id))) {
            const old = r.scheduled_start ? new Date(r.scheduled_start) : null;
            const [y, m, d] = value.split("-").map(Number);
            const start = new Date(y!, m! - 1, d!, old?.getHours() ?? 8, old?.getMinutes() ?? 0);
            const mins = old && r.scheduled_end ? (new Date(r.scheduled_end).getTime() - old.getTime()) / 60000 : 60;
            if (await rescheduleJob({ jobId: r.id, start, end: new Date(start.getTime() + mins * 60000), assignee: r.assigned_to ?? null, quiet: true })) moved++;
          }
          toast.success(`${moved} job(s) moved`); qc.invalidateQueries({ queryKey: [queryKey] }); selection.clear(); setAction(""); return;
        }
        const payload = action === "status" ? { status: value } : action === "assign" ? { assigned_to: value || null } : action === "add_tag" ? { tags: [value.trim()] } : {};
        await workflows.bulkUpdate(table, selection.ids, action as "archive", payload);
        toast.success(`${selection.ids.length} records updated together`); qc.invalidateQueries({ queryKey: [queryKey] }); selection.clear(); setAction("");
      } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
    }}>Apply</Button>
    <Button size="sm" variant="ghost" onClick={selection.clear}>Clear</Button>
    <span className="sr-only">{selectedRows.length} selected rows loaded</span>
  </div>;
}

export function ClientMessageBulk({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [channel, setChannel] = useState<"email" | "sms">("email"); const [audience, setAudience] = useState<"all" | "tag" | "winback">("all"); const [tag, setTag] = useState(""); const [months, setMonths] = useState("6"); const [subject, setSubject] = useState(""); const [body, setBody] = useState(""); const [busy, setBusy] = useState(false);
  return <Modal open={open} onClose={onClose} title="Message clients"><form className="space-y-3" onSubmit={async (e) => {
    e.preventDefault(); setBusy(true);
    try { const n = await workflows.queueClientMessages(channel, audience, tag, audience === "winback" ? +months : null, subject, body); toast.success(`${n} messages queued`); qc.invalidateQueries({ queryKey: [keys.messageLog] }); onClose(); }
    catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }}>
    <div className="grid grid-cols-2 gap-2"><select aria-label="Message channel" className="h-9 rounded border bg-background px-2" value={channel} onChange={(e) => setChannel(e.target.value as "email" | "sms")}><option value="email">Email</option><option value="sms">SMS</option></select><select aria-label="Audience" className="h-9 rounded border bg-background px-2" value={audience} onChange={(e) => setAudience(e.target.value as "all" | "tag" | "winback")}><option value="all">All clients</option><option value="tag">By tag</option><option value="winback">No job in X months</option></select></div>
    {audience === "tag" && <Input placeholder="Client tag" value={tag} onChange={(e) => setTag(e.target.value)} required />}{audience === "winback" && <Input type="number" min="1" max="120" value={months} onChange={(e) => setMonths(e.target.value)} />}
    {channel === "email" && <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />}
    <textarea aria-label="Message" className="min-h-24 w-full rounded-md border bg-background p-3 text-sm" placeholder={"Message — use {{client_name}} for their name"} value={body} onChange={(e) => setBody(e.target.value)} required />
    <p className="text-xs text-muted-foreground">Opted-out clients are excluded. Recipient selection and queueing happen together.</p><Button type="submit" disabled={busy}>{busy ? "Queueing…" : "Queue messages"}</Button>
  </form></Modal>;
}

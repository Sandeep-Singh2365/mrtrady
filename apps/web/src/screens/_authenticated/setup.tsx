import { keys } from "@/lib/queryKeys";
import { useState } from "react";
import { ClientPicker } from "@/components/ClientPicker";
import { createFileRoute, useNavigate } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { setupRepo } from "@/lib/repos/settingsAdmin";
import { rows } from "@/lib/repos/rows";
import { PageHeader } from "@/components/AppShell";
import { Card, Del, QuickAdd, Table } from "@/components/Kit";
import { unwrap, useItems } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { BADGES } from "@/lib/badges";
import { TagManager } from "@/components/Tags";

export const Route = createFileRoute("/_authenticated/setup")({
  head: () => ({ meta: [{ title: "Job setup — Mr Trady" }] }),
  component: Setup,
});


type TplLine = { description: string; qty: number; unit_price: number; item_id?: string | null };

function Setup() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: items = [] } = useItems();
  const { data: queues = [] } = useQuery({ queryKey: [keys.queues], queryFn: async () => unwrap(await setupRepo.queues()) });
  const { data: tpls = [] } = useQuery({ queryKey: [keys.templatesJob], queryFn: async () => unwrap(await setupRepo.jobTemplates()) });
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.queues] }); qc.invalidateQueries({ queryKey: [keys.templatesJob] }); };

  async function useTemplate(t: (typeof tpls)[number], clientId: string) {
    const site = clientId ? (await setupRepo.firstSite(clientId)).data?.[0] : null;
    const j = await rows("jobs").insertReturningId({ client_id: clientId || null, site_id: site?.id ?? null, title: t.title, description: t.description, badges: t.badges, status: "work_order" });
    if (j.error || !j.data) { toast.error(j.error?.message ?? "Could not create job"); return; }
    const lines = (t.lines as TplLine[]) ?? [];
    if (lines.length) await rows("job_materials").insert(lines.map((l) => ({ job_id: j.data!.id, description: l.description, qty: l.qty, unit_price: l.unit_price, item_id: l.item_id ?? null })));
    navigate({ to: "/jobs/$id", params: { id: j.data.id } });
  }

  return (
    <>
      <PageHeader title="Job setup" subtitle="Job queues and reusable job templates." />
      <div className="grid gap-6 p-6 lg:grid-cols-2">
        <TagManager />
        <Card title="Job queues">
          <p className="text-sm text-muted-foreground">Park jobs that are waiting on something, e.g. "Waiting on parts" or "Follow up".</p>
          <QuickAdd fields={[["name", "Queue name"], ["color", "Colour", "color"]]} onAdd={async (r) => { await rows("job_queues").insert({ name: r.name!, color: r.color ?? "#f97316", sort: queues.length }); refresh(); }} />
          <Table head={["", "Queue", ""]} rows={queues.map((q) => [<span key="c" className="inline-block h-3 w-3 rounded-full" style={{ background: q.color }} />, q.name, <Del key="d" onClick={async () => { await rows("job_queues").remove(q.id); refresh(); }} />])} />
        </Card>
        <Card title="Job templates">
          <QuickAdd fields={[["name", "Template name"], ["title", "Job title"], ["description", "Description"]]} onAdd={async (r) => { await rows("job_templates").insert({ name: r.name!, title: r.title ?? r.name!, description: r.description ?? null }); refresh(); }} />
          {tpls.map((t) => {
            const lines = (t.lines as TplLine[]) ?? [];
            return (
              <div key={t.id} className="space-y-2 rounded-md border p-3">
                <div className="flex items-center justify-between"><b>{t.name}</b><Del onClick={async () => { await rows("job_templates").remove(t.id); refresh(); }} /></div>
                <div className="text-sm text-muted-foreground">{t.title}</div>
                <div className="flex flex-wrap gap-1">
                  {BADGES.map((b) => (
                    <button key={b} onClick={async () => { const next = t.badges.includes(b) ? t.badges.filter((x) => x !== b) : [...t.badges, b]; await rows("job_templates").update(t.id, { badges: next }); refresh(); }} className={`rounded-full border px-2 py-0.5 text-xs ${t.badges.includes(b) ? "bg-primary text-primary-foreground" : ""}`}>{b}</button>
                  ))}
                </div>
                <ul className="text-sm">{lines.map((l, i) => <li key={i}>{l.qty} × {l.description}</li>)}</ul>
                <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value="" onChange={async (e) => { const it = items.find((x) => x.id === e.target.value); if (!it) return; await rows("job_templates").update(t.id, { lines: [...lines, { description: it.name, qty: 1, unit_price: Number(it.unit_price), item_id: it.id }] }); refresh(); }}>
                  <option value="">Add material/labour line…</option>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
                <div className="flex gap-2">
                  <TemplateClient onCreate={(clientId) => useTemplate(t, clientId)} />
                </div>
              </div>
            );
          })}
        </Card>
      </div>
    </>
  );
}

/** Pick a client (searchable) then create a job from the template. */
function TemplateClient({ onCreate }: { onCreate: (clientId: string) => void }) {
  const [clientId, setClientId] = useState("");
  return (
    <>
      <ClientPicker className="flex-1" allowEmpty placeholder="No client" value={clientId} onChange={(id) => setClientId(id)} />
      <Button size="sm" onClick={() => onCreate(clientId)}>Create job</Button>
    </>
  );
}

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@/compat/router";
import { keys } from "@/lib/queryKeys";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/Modal";
import { money, today } from "@mrtrady/domain/money";
import { progressClaim } from "@/lib/phase5";
import { toast } from "@/lib/toast";
import { Gantt, ProgressClaims } from "@/components/Gantt";
import { usePagedQuery } from "@/lib/use-paged-query";
import { Pager } from "@/components/Pager";
import { MobileRow } from "@/components/MobileTable";
import { ClientPicker } from "@/components/ClientPicker";
import { projectsRepo } from "@/lib/repos/projects";
import { workflows } from "@/lib/repos/workflows";

export const Route = createFileRoute("/_authenticated/projects")({ head: () => ({ meta: [{ title: "Projects — Mr Trady" }] }), component: ProjectsPage });
type Stage = { id: string; name: string; cost_centre: string | null; value: number; budget: number; actual: number; pct_complete: number; start_date: string | null; end_date: string | null; sort: number };

function ProjectsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false); const [selected, setSelected] = useState<string | null>(null); const [search, setSearch] = useState(""); const [name, setName] = useState(""); const [client, setClient] = useState(""); const [contract, setContract] = useState(""); const [retention, setRetention] = useState("5");
  const pg = usePagedQuery("projects", { search }, (from, to) => projectsRepo.list(from, to, search));
  const rows = pg.rows;
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.projects] });
  async function create(e: React.FormEvent) {
    e.preventDefault();
    try { await projectsRepo.create({ name, client_id: client, contract_value: +contract || 0, retention_pct: +retention }); setOpen(false); setName(""); setClient(""); refresh(); toast.success("Project created"); }
    catch (e) { toast.error((e as Error).message); }
  }
  return <>
    <PageHeader title="Projects & variations" subtitle="Cost centres, stage budgets, Gantt scheduling, variations and progress claims with retention" actions={<><Input placeholder="Search projects…" className="w-44" value={search} onChange={(e) => setSearch(e.target.value)} /><Button onClick={() => setOpen(true)}>New project</Button></>} />
    <div className="space-y-3 p-4 sm:p-6">{rows.map((p) => {
      const stages = p.project_stages ?? []; const claims = p.progress_claims ?? [];
      const value = stages.reduce((s: number, x: { value: number }) => s + Number(x.value), 0);
      const budget = stages.reduce((s: number, x: { budget: number }) => s + Number(x.budget), 0);
      const actual = stages.reduce((s: number, x: { actual: number }) => s + Number(x.actual), 0);
      return <div key={p.id} className="rounded-lg border bg-card p-4">
        <div className="hidden flex-wrap items-center gap-4 md:flex"><div className="flex-1"><button className="text-left font-medium hover:underline" onClick={() => setSelected(selected === p.id ? null : p.id)}>{p.name}</button><p className="text-xs text-muted-foreground">{p.clients?.name} · Contract {money(p.contract_value)} · {stages.length} stages</p></div><div className="text-right text-sm"><p>Stage value {money(value)}</p><p className={actual > budget ? "text-destructive" : "text-muted-foreground"}>Cost {money(actual)} / {money(budget)}</p></div><span className="text-xs text-muted-foreground">{claims.length} claims</span><Button size="sm" variant="outline" onClick={() => setSelected(selected === p.id ? null : p.id)}>{selected === p.id ? "Close" : "Manage"}</Button><Button size="sm" variant="ghost" onClick={async () => { if (!confirm("Delete this project, its stages, tasks and claims?")) return; try { await projectsRepo.remove(p.id); refresh(); } catch (e) { toast.error((e as Error).message); } }}>Delete</Button></div>
        <div className="md:hidden"><MobileRow title={p.name} subtitle={p.clients?.name} meta={`Contract ${money(p.contract_value)} · Cost ${money(actual)} / ${money(budget)} · ${claims.length} claims`} actions={<Button size="sm" variant="outline" onClick={() => setSelected(selected === p.id ? null : p.id)}>{selected === p.id ? "Close" : "Manage"}</Button>} /></div>
        {selected === p.id && <ProjectDetail projectId={p.id} onChanged={refresh} />}
      </div>;
    })}{!rows.length && <p className="p-6 text-center text-sm text-muted-foreground">No projects found.</p>}<Pager {...pg} /></div>
    <Modal open={open} onClose={() => setOpen(false)} title="New project"><form onSubmit={create} className="space-y-3"><Input placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} required /><ClientPicker value={client} onChange={setClient} /><Input type="number" min="0" step="0.01" placeholder="Contract value (ex tax)" value={contract} onChange={(e) => setContract(e.target.value)} /><label className="block text-sm">Retention %<Input type="number" min="0" max="100" step="0.5" value={retention} onChange={(e) => setRetention(e.target.value)} /></label><Button type="submit" disabled={!client}>Create project</Button></form></Modal>
  </>;
}

function ProjectDetail({ projectId, onChanged }: { projectId: string; onChanged: () => void }) {
  const qc = useQueryClient();
  const { data: stages = [] } = useQuery({ queryKey: [keys.projects, projectId, "stages"], queryFn: async () => { const r = await projectsRepo.stages(projectId); if (r.error) throw r.error; return r.data; } });
  const { data: tasks = [] } = useQuery({ queryKey: [keys.projects, projectId, "tasks"], queryFn: async () => { const r = await projectsRepo.tasks(projectId); if (r.error) throw r.error; return r.data; } });
  const [editing, setEditing] = useState<Stage | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.projects, projectId] }); onChanged(); };
  return <div className="mt-4 grid gap-4 border-t pt-4 lg:grid-cols-2">
    <div className="space-y-2"><div className="flex items-center justify-between"><h4 className="font-semibold">Cost centres / stages</h4><Button size="sm" variant="outline" onClick={() => setEditing({ id: "", name: "", cost_centre: "", value: 0, budget: 0, actual: 0, pct_complete: 0, start_date: today(), end_date: today(), sort: stages.length })}>Add stage</Button></div>
      {stages.map((s) => <button key={s.id} className="block w-full rounded border p-2 text-left text-sm" onClick={() => setEditing(s)}><span className="font-medium">{s.name}</span> <span className="text-muted-foreground">· {money(s.value)} · {s.pct_complete}% · actual {money(s.actual)}</span></button>)}
      <StageEditor stage={editing} projectId={projectId} onClose={() => setEditing(null)} onSaved={refresh} />
      <ProgressClaims projectId={projectId} />
    </div>
    <div><h4 className="mb-2 font-semibold">Gantt schedule</h4><Gantt projectId={projectId} tasks={tasks} onOpen={() => toast("Open the linked job from Jobs to edit its details")} /><p className="mt-2 text-xs text-muted-foreground">Tasks with a linked job reschedule that job in the same transaction. Add tasks from a job’s Project field.</p></div>
  </div>;
}

function StageEditor({ stage, projectId, onClose, onSaved }: { stage: Stage | null; projectId: string; onClose: () => void; onSaved: () => void }) {
  const [s, setS] = useState<Stage | null>(stage);
  useEffect(() => setS(stage), [stage]);
  if (!s) return null;
  const set = (k: keyof Stage, v: string | number) => setS({ ...s, [k]: v });
  const claim = progressClaim({ stages: [{ value: s.value, pct_complete: s.pct_complete }], variationsApproved: 0, retentionPct: 0, previouslyClaimed: 0, contractValue: s.value });
  return <Modal open onClose={onClose} title={s.id ? "Edit stage" : "New stage"}><div className="grid grid-cols-2 gap-3"><Input className="col-span-2" placeholder="Stage name" value={s.name} onChange={(e) => set("name", e.target.value)} /><Input placeholder="Cost centre code" value={s.cost_centre ?? ""} onChange={(e) => set("cost_centre", e.target.value)} /><label className="text-xs">% complete<Input type="number" min="0" max="100" value={s.pct_complete} onChange={(e) => set("pct_complete", +e.target.value)} /></label><label className="text-xs">Stage value<Input type="number" min="0" value={s.value} onChange={(e) => set("value", +e.target.value)} /></label><label className="text-xs">Budget cost<Input type="number" min="0" value={s.budget} onChange={(e) => set("budget", +e.target.value)} /></label><label className="text-xs">Actual cost<Input type="number" min="0" value={s.actual} onChange={(e) => set("actual", +e.target.value)} /></label><label className="text-xs">Sort<Input type="number" value={s.sort} onChange={(e) => set("sort", +e.target.value)} /></label><label className="text-xs">Start<Input type="date" value={s.start_date ?? ""} onChange={(e) => set("start_date", e.target.value)} /></label><label className="text-xs">End<Input type="date" value={s.end_date ?? ""} onChange={(e) => set("end_date", e.target.value)} /></label></div><p className="mt-2 text-xs text-muted-foreground">Claimable at this completion: {money(claim.thisClaim)}</p><div className="mt-4 flex justify-between">{s.id ? <Button variant="ghost" onClick={async () => { try { await projectsRepo.removeStage(s.id); onClose(); onSaved(); } catch (e) { toast.error((e as Error).message); } }}>Delete</Button> : <span />}<Button onClick={async () => { try { await workflows.saveProjectStage(projectId, s.id || null, s as unknown as Record<string, unknown>); onClose(); onSaved(); toast.success("Stage saved"); } catch (e) { toast.error((e as Error).message); } }} disabled={!s.name.trim()}>Save stage</Button></div></Modal>;
}

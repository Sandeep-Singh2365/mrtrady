import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { keys } from "@/lib/queryKeys";
import { addDays, differenceInDays, format } from "date-fns";
import { money } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";
import { projectsRepo } from "@/lib/repos/projects";
import { workflows } from "@/lib/repos/workflows";

export type GanttTask = { id: string; name: string; start_date: string; end_date: string; progress: number; depends_on: string[]; job_id: string | null; milestone: boolean };
export function Gantt({ projectId, tasks, onOpen }: { projectId: string; tasks: GanttTask[]; onOpen: (id: string) => void }) {
  const qc = useQueryClient();
  const [shift, setShift] = useState<{ id: string; dx: number } | null>(null);
  const startX = useRef(0);
  if (!tasks.length) return <p className="p-4 text-sm text-muted-foreground">No tasks yet. Add jobs to this project to build the schedule.</p>;
  const origin = new Date(Math.min(...tasks.map((t) => +new Date(t.start_date))));
  const end = new Date(Math.max(...tasks.map((t) => +new Date(t.end_date))));
  const days = differenceInDays(end, origin) + 1;
  const width = Math.max(days * 34, 400);
  function down(e: React.PointerEvent, id: string) { startX.current = e.clientX; (e.target as Element).setPointerCapture?.(e.pointerId); setShift({ id, dx: 0 }); }
  function move(e: React.PointerEvent) { if (shift) setShift({ ...shift, dx: Math.round((e.clientX - startX.current) / 34) }); }
  async function up() {
    if (!shift) return;
    const current = shift; setShift(null);
    if (!current.dx) return;
    const changed = tasks.filter((t) => t.id === current.id).map((t) => ({ id: t.id, start_date: format(addDays(new Date(t.start_date), current.dx), "yyyy-MM-dd"), end_date: format(addDays(new Date(t.end_date), current.dx), "yyyy-MM-dd") }));
    try { await workflows.saveProjectTasks(projectId, changed); qc.invalidateQueries({ queryKey: [keys.projects, projectId] }); qc.invalidateQueries({ queryKey: [keys.jobs] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  return <div className="overflow-x-auto rounded-lg border bg-card p-3">
    <div className="relative" style={{ width }}>
      <div className="flex border-b text-[10px] text-muted-foreground">{Array.from({ length: days }, (_, i) => <span key={i} className="w-[34px] shrink-0 border-l px-0.5">{format(addDays(origin, i), "d MMM")}</span>)}</div>
      {tasks.map((t) => {
        const dx = shift?.id === t.id ? shift.dx : 0;
        const left = (differenceInDays(new Date(t.start_date), origin) + dx) * 34;
        const w = t.milestone ? 12 : Math.max(1, differenceInDays(new Date(t.end_date), new Date(t.start_date)) + 1) * 34 - 3;
        return <div key={t.id} className="relative mt-2 h-8">
          <button type="button" aria-label={`Open ${t.name}`} className="absolute left-0 top-1 z-0 h-6 w-40 truncate text-left text-xs hover:text-primary" onClick={() => onOpen(t.id)}>{t.name}</button>
          <div role="button" tabIndex={0} aria-label={`Move ${t.name} by one day`} onPointerDown={(e) => down(e, t.id)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setShift(null)} onKeyDown={async (e) => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); try { await workflows.saveProjectTasks(projectId, [{ id: t.id, start_date: format(addDays(new Date(t.start_date), e.key === "ArrowLeft" ? -1 : 1), "yyyy-MM-dd"), end_date: format(addDays(new Date(t.end_date), e.key === "ArrowLeft" ? -1 : 1), "yyyy-MM-dd") }]); qc.invalidateQueries({ queryKey: [keys.projects, projectId] }); qc.invalidateQueries({ queryKey: [keys.jobs] }); } catch (err) { toast.error((err as Error).message); } }} className="absolute top-1 z-10 h-6 cursor-grab touch-none select-none overflow-hidden rounded bg-primary/80 text-[10px] text-primary-foreground active:cursor-grabbing" style={{ left: 176 + left, width: Math.max(w, 12), marginLeft: t.milestone ? 0 : undefined }}>
            {!t.milestone && <><span className="absolute inset-y-0 left-0 bg-success/70" style={{ width: `${t.progress}%` }} /><span className="relative px-1">{t.progress}%</span></>}
          </div>
        </div>;
      })}
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Drag a bar to reschedule its task and linked job together. Keyboard: focus a bar and use arrow keys.</p>
  </div>;
}

export function ProgressClaims({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const { data: claims = [] } = useQuery({ queryKey: [keys.projects, projectId, "claims"], queryFn: async () => { const r = await projectsRepo.claims(projectId); if (r.error) throw r.error; return r.data; } });
  async function create() {
    try { const id = await workflows.createProgressClaim(projectId); setSelected(id); qc.invalidateQueries({ queryKey: [keys.projects, projectId] }); toast.success("Progress claim calculated and saved"); }
    catch (e) { toast.error((e as Error).message); }
  }
  const claim = claims.find((c) => c.id === selected);
  return <div className="space-y-3 rounded-lg border bg-card p-4"><div className="flex items-center justify-between"><h3 className="font-semibold">Progress claims</h3><Button size="sm" onClick={create}>New claim</Button></div>
    {claims.map((c) => <button key={c.id} onClick={() => setSelected(c.id)} className="mr-2 rounded border px-2 py-1 text-sm">#{c.claim_no} · {money(c.this_claim)}</button>)}
    {claim && <div className="rounded border p-3 text-sm"><p>Gross work to date: {money(claim.gross_to_date)}</p><p>Less retention: −{money(claim.retention)}</p><p>Previously claimed: −{money(claim.previously_claimed)}</p><p className="mt-2 font-bold">This claim: {money(claim.this_claim)}</p><Button className="mt-3" size="sm" variant="outline" onClick={() => window.print()}>Print claim</Button></div>}
  </div>;
}

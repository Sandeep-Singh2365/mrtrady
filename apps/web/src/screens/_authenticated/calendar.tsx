import { scheduleRepo } from "@/lib/repos/schedule";
import { keys } from "@/lib/queryKeys";
import { rescheduleJob } from "@/lib/schedule";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { addDays, format, startOfDay } from "date-fns";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { unwrap, useStaff } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { DayAgenda } from "@/components/DayAgenda";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({ meta: [{ title: "Calendar — Mr Trady" }] }),
  component: Calendar,
});

const DAYS = 7;

function Calendar() {
  const qc = useQueryClient();
  const { data: staff = [] } = useStaff();
  const [start, setStart] = useState(() => startOfDay(new Date()));
  const end = addDays(start, DAYS);
  const { data: jobs = [] } = useQuery({ queryKey: [keys.calendar, start.toISOString()], queryFn: async () => unwrap(await scheduleRepo.calendarJobs(start, end)) });
  const days = Array.from({ length: DAYS }, (_, i) => addDays(start, i));
  const unscheduled = jobs.filter((j) => !j.scheduled_start);

  const [picked, setPicked] = useState<string | null>(null);
  async function drop(e: React.DragEvent | null, staffId: string | null, day: Date, given?: string) {
    const id = given ?? e?.dataTransfer.getData("job"); if (!id) return;
    const j = jobs.find((x) => x.id === id); if (!j) return;
    const oldStart = j.scheduled_start ? new Date(j.scheduled_start) : null;
    const dur = oldStart && j.scheduled_end ? new Date(j.scheduled_end).getTime() - oldStart.getTime() : 2 * 36e5;
    const s = new Date(day); s.setHours(oldStart?.getHours() ?? 8, oldStart?.getMinutes() ?? 0);
    if (await rescheduleJob({ jobId: id, start: s, end: new Date(s.getTime() + dur), assignee: staffId, quiet: true })) toast.success(`Job #${j.job_no} moved`);
    qc.invalidateQueries({ queryKey: [keys.calendar] });
  }
  const rowsFor = [...staff.map((s) => ({ id: s.id as string | null, name: s.full_name, color: s.color })), { id: null, name: "Unassigned", color: "" }];
  const inCell = (sid: string | null, day: Date) => jobs.filter((j) => j.scheduled_start && j.assigned_to === sid && new Date(j.scheduled_start) < addDays(day, 1) && new Date(j.scheduled_end ?? j.scheduled_start) >= day);

  return (
    <>
      <PageHeader title="Calendar" subtitle="Drag jobs between staff and days, or tap Move then a person." actions={<div className="hidden gap-2 md:flex"><Button variant="outline" onClick={() => setStart(addDays(start, -DAYS))}>←</Button><Button variant="outline" onClick={() => setStart(startOfDay(new Date()))}>Today</Button><Button variant="outline" onClick={() => setStart(addDays(start, DAYS))}>→</Button></div>} />
      {picked && <div className="no-print sticky hidden md:flex top-0 z-20 items-center gap-2 border-b bg-primary px-4 py-2 text-sm text-primary-foreground">Tap a person and day to place job #{jobs.find((j) => j.id === picked)?.job_no}. <button className="ml-auto underline" onClick={() => setPicked(null)}>Cancel</button></div>}
      <DayAgenda day={start} onDay={(d) => setStart(startOfDay(d))} rows={rowsFor} jobs={jobs} unscheduled={unscheduled} picked={picked} onPick={setPicked} onPlace={(sid, d) => { if (picked) void drop(null, sid, d, picked); }} />
      <div className="hidden flex-col gap-4 p-4 md:flex md:flex-row md:p-6">
        <details className="order-2 rounded-lg border bg-card p-3 md:order-none md:w-56 md:shrink-0" open={typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches}>
          <summary className="cursor-pointer list-none text-sm font-semibold">Not scheduled ({unscheduled.length})</summary>
          <p className="mt-2 text-[11px] text-muted-foreground">On a phone or tablet: tap a job, then tap a day. Press and hold a booked job to move it.</p>
          <div className="mt-2 max-h-[50vh] space-y-2 overflow-y-auto md:max-h-none">
            {unscheduled.map((j) => <div key={j.id} draggable onDragStart={(e) => e.dataTransfer.setData("job", j.id)} onClick={() => setPicked(picked === j.id ? null : j.id)} className={`cursor-grab rounded-md border p-2 text-xs ${picked === j.id ? "border-primary bg-primary/10" : "bg-background"}`}><b>#{j.job_no}</b> {j.title}<div className="text-muted-foreground">{j.clients?.name}</div></div>)}
            {!unscheduled.length && <p className="text-xs text-muted-foreground">All jobs scheduled.</p>}
          </div>
        </details>
        <div className="order-1 flex-1 overflow-x-auto rounded-lg border bg-card md:order-none">
          <table className="w-full min-w-[900px] table-fixed text-xs">
            <thead><tr className="bg-muted"><th className="w-32 p-2 text-left">Staff</th>{days.map((d) => <th key={d.toISOString()} className="p-2 text-left">{format(d, "EEE d MMM")}</th>)}</tr></thead>
            <tbody className="divide-y">{rowsFor.map((s) => (
              <tr key={s.id ?? "none"}>
                <td className="p-2 font-medium"><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: s.color || "currentColor" }} />{s.name}</td>
                {days.map((d) => (
                  <td key={d.toISOString()} className="h-20 border-l p-1 align-top" onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, s.id, d)} onClick={() => { if (picked) { drop(null, s.id, d, picked); setPicked(null); } }}>
                    {inCell(s.id, d).map((j) => (
                      <Link key={j.id} to="/jobs/$id" params={{ id: j.id }} draggable onDragStart={(e) => e.dataTransfer.setData("job", j.id)} onContextMenu={(e) => { e.preventDefault(); setPicked(j.id); }} className="mb-1 block cursor-grab rounded border-l-4 bg-accent p-1 text-accent-foreground" style={{ borderLeftColor: s.color || undefined }}>
                        {format(new Date(j.scheduled_start!), "h:mma")} #{j.job_no} {j.title}
                      </Link>
                    ))}
                  </td>
                ))}
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </>
  );
}

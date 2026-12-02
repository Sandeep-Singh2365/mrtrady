import { scheduleRepo } from "@/lib/repos/schedule";
import { rescheduleJob } from "@/lib/schedule";
import { createFileRoute, Link, ClientOnly } from "@/compat/router";
import { useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { ensureSiteCoords } from "@/lib/geo";
import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { toast } from "@/lib/toast";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { useStaff } from "@/lib/data";
import { useQuery } from "@tanstack/react-query";
import { jobsRepo } from "@/lib/repos/jobs";
import { qk, keys } from "@/lib/queryKeys";
import { Button } from "@/components/ui/button";
import { DayAgenda } from "@/components/DayAgenda";

const JobsMap = lazy(() => import("@/components/JobsMap"));
type MapPin = import("@/components/JobsMap").MapPin;

export const Route = createFileRoute("/_authenticated/dispatch")({
  head: () => ({ meta: [{ title: "Dispatch board — Mr Trady" }] }),
  component: Dispatch,
});

function Dispatch() {
  const { data: staff = [] } = useStaff();
  const qc = useQueryClient();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  // Only this week's bookings plus open unscheduled jobs — never the whole job history.
  const { data: jobs = [] } = useQuery({ queryKey: [...qk.jobs.all, "schedule", weekStart.toISOString()], queryFn: () => jobsRepo.forSchedule(weekStart, addDays(weekStart, 7)) });
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const active = jobs.filter((j) => !["paid", "cancelled", "invoiced"].includes(j.status));
  const unscheduled = active.filter((j) => !j.scheduled_start);
  const rows = [...staff.filter((s) => s.active), { id: "", full_name: "Unassigned", color: "" }];
  const [view, setView] = useState<"board" | "map">("board");
  const [day, setDay] = useState(() => new Date(new Date().setHours(0, 0, 0, 0)));
  // Touch screens can't drag: tap "Move" on a job, then tap the person/day to place it.
  const [picked, setPicked] = useState<string | null>(null);

  async function drop(jobId: string, staffId: string, day: Date) {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    const prev = job.scheduled_start ? new Date(job.scheduled_start) : null;
    const start = new Date(day);
    start.setHours(prev?.getHours() ?? 8, prev?.getMinutes() ?? 0, 0, 0);
    const dur =
      job.scheduled_start && job.scheduled_end
        ? new Date(job.scheduled_end).getTime() - new Date(job.scheduled_start).getTime()
        : 2 * 3600000;
    if (!(await rescheduleJob({ jobId, start, end: new Date(start.getTime() + dur), assignee: staffId || null, quiet: true }))) return;
    toast.success(`Booked ${format(start, "EEE d MMM h:mm a")}`);
    qc.invalidateQueries({ queryKey: qk.jobs.all });
  }

  const Card = ({ j }: { j: (typeof jobs)[number] }) => (
    <Link
      to="/jobs/$id"
      params={{ id: j.id }}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", j.id)}
      className="block cursor-grab rounded-md border-l-4 border-primary bg-card p-2 text-xs shadow-sm hover:shadow"
      style={j.profiles?.color ? { borderLeftColor: j.profiles.color } : undefined}
    >
      <div className="flex items-start justify-between gap-1"><span className="font-semibold">#{j.job_no} {j.title}</span><button type="button" aria-label={`Move job ${j.job_no}`} className={`shrink-0 rounded border px-1 text-[10px] ${picked === j.id ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPicked(picked === j.id ? null : j.id); }}>Move</button></div>
      <div className="truncate text-muted-foreground">
        {j.scheduled_start && format(new Date(j.scheduled_start), "h:mm a")} {j.clients?.name}
      </div>
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Dispatch board"
        subtitle="Drag jobs onto a staff member and day to book them."
        actions={
          <>
            <span className="hidden gap-2 md:flex">
            <Button variant="outline" size="icon" onClick={() => setWeekStart(addDays(weekStart, -7))}><ChevronLeft /></Button>
            <Button variant="outline" onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}>This week</Button>
            <Button variant="outline" size="icon" onClick={() => setWeekStart(addDays(weekStart, 7))}><ChevronRight /></Button>
            </span>
            <Button variant={view === "map" ? "default" : "outline"} onClick={() => setView(view === "map" ? "board" : "map")}>{view === "map" ? "Board" : "Map"}</Button>
          </>
        }
      />
      {view === "map" && <DispatchMap week={`${format(weekStart, "d MMM")} – ${format(addDays(weekStart, 6), "d MMM")}`} jobs={active.filter((j) => j.scheduled_start && new Date(j.scheduled_start) >= weekStart && new Date(j.scheduled_start) < addDays(weekStart, 7))} />}
      {view === "board" && picked && <div className="no-print sticky hidden md:flex top-0 z-20 items-center gap-2 border-b bg-primary px-4 py-2 text-sm text-primary-foreground">Tap a person and day to place job #{jobs.find((j) => j.id === picked)?.job_no}. <button className="ml-auto underline" onClick={() => setPicked(null)}>Cancel</button></div>}
      {view === "board" && <DayAgenda day={day} onDay={(d) => { setDay(d); if (d < weekStart || d >= addDays(weekStart, 7)) setWeekStart(startOfWeek(d, { weekStartsOn: 1 })); }} rows={rows.map((r) => ({ id: r.id || null, name: r.full_name, color: r.color }))} jobs={active} unscheduled={unscheduled} picked={picked} onPick={setPicked} onPlace={(sid, d) => { if (picked) void drop(picked, sid ?? "", d); }} />}
      {view === "board" && <div className="hidden flex-col gap-4 p-4 md:flex md:flex-row md:p-6">
        {/* Phones: schedule first, unscheduled jobs in a collapsible drawer below it. */}
        <details className="order-2 rounded-lg border bg-card p-2 md:order-none md:w-56 md:shrink-0 md:border-0 md:bg-transparent md:p-0" open={typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches}>
          <summary className="cursor-pointer list-none py-1 text-sm font-semibold md:cursor-default">Unscheduled ({unscheduled.length}) <span className="text-xs font-normal text-muted-foreground md:hidden">— tap to show, then “Move” to place</span></summary>
          <div className="mt-2 max-h-[50vh] space-y-2 overflow-y-auto md:max-h-none">{unscheduled.map((j) => <Card key={j.id} j={j} />)}</div>
        </details>
        <div className="order-1 min-w-0 flex-1 overflow-x-auto rounded-lg border bg-card md:order-none">
          <div className="grid min-w-[900px]" style={{ gridTemplateColumns: "140px repeat(7, 1fr)" }}>
            <div className="border-b bg-muted p-2" />
            {days.map((d) => (
              <div key={d.toISOString()} className={`border-b border-l bg-muted p-2 text-center text-xs font-semibold ${isSameDay(d, new Date()) ? "text-primary" : ""}`}>
                {format(d, "EEE d MMM")}
              </div>
            ))}
            {rows.map((s) => (
              <div key={s.id || "none"} className="contents">
                <div className="flex items-center gap-2 border-b p-2 text-sm font-medium">
                  {s.color && <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.color }} />}
                  {s.full_name}
                </div>
                {days.map((d) => (
                  <div
                    key={d.toISOString()}
                    className="min-h-24 space-y-1 border-b border-l p-1 transition-colors"
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.currentTarget.classList.add("bg-accent");
                    }}
                    onDragLeave={(e) => e.currentTarget.classList.remove("bg-accent")}
                    onDrop={(e) => {
                      e.currentTarget.classList.remove("bg-accent");
                      drop(e.dataTransfer.getData("text/plain"), s.id, d);
                    }}
                    onClick={() => { if (picked) { drop(picked, s.id, d); setPicked(null); } }}
                  >
                    {active
                      .filter((j) => (j.assigned_to ?? "") === s.id && j.scheduled_start && isSameDay(new Date(j.scheduled_start), d))
                      .sort((a, b) => a.scheduled_start!.localeCompare(b.scheduled_start!))
                      .map((j) => <Card key={j.id} j={j} />)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>}
    </>
  );
}

type DJob = Awaited<ReturnType<typeof jobsRepo.forSchedule>>[number];
function DispatchMap({ jobs, week }: { jobs: DJob[]; week: string }) {
  const qc = useQueryClient();
  const siteIds = [...new Set(jobs.map((j) => j.site_id).filter(Boolean) as string[])];
  const { data: sites = [] } = useQuery({
    queryKey: [keys.siteCoords, siteIds.join(",")],
    queryFn: async () => (await scheduleRepo.siteCoords(siteIds)).data ?? [],
  });
  const { data: locs = [] } = useQuery({
    queryKey: [keys.staffLocationsDispatch],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data } = await scheduleRepo.recentStaffLocations();
      const seen = new Set<string>();
      return (data ?? []).filter((r) => !seen.has(r.user_id) && seen.add(r.user_id));
    },
  });
  useEffect(() => {
    if (sites.some((s) => s.lat == null && s.address)) ensureSiteCoords(sites).then((n) => { if (n) qc.invalidateQueries({ queryKey: [keys.siteCoords] }); });
  }, [sites, qc]);
  const pins: MapPin[] = [
    ...jobs.flatMap((j) => { const s = sites.find((x) => x.id === j.site_id); return s?.lat != null ? [{ id: j.id, lat: s.lat, lng: s.lng!, color: j.profiles?.color ?? "#64748b", label: `#${j.job_no} ${j.title}\n${j.clients?.name ?? ""}\n${j.scheduled_start ? format(new Date(j.scheduled_start), "EEE h:mm a") : ""} · ${j.profiles?.full_name ?? "Unassigned"}` }] : []; }),
    ...locs.map((l) => ({ id: `s-${l.user_id}`, lat: l.lat, lng: l.lng, kind: "staff" as const, color: l.profiles?.color ?? "#2563eb", label: `${l.profiles?.full_name ?? "Staff"} (live)` })),
  ];
  return (
    <div className="space-y-2 p-6">
      <p className="text-sm text-muted-foreground"><b>{week}:</b> {jobs.length} job(s), {pins.filter((p) => p.kind !== "staff").length} on the map. Job pins are coloured by staff member. Round dots are staff live positions. Jobs without a mappable address are left off.</p>
      <ClientOnly fallback={<div className="h-[70vh] rounded-lg border bg-muted" />}>
        <Suspense fallback={<div className="h-[70vh] rounded-lg border bg-muted" />}><JobsMap pins={pins} height="h-[70vh]" /></Suspense>
      </ClientOnly>
    </div>
  );
}

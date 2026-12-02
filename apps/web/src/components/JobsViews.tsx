import { lazy, Suspense, useEffect, useState } from "react";
import { ClientOnly, Link } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, addMonths, endOfMonth, format, isSameDay, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { scheduleRepo } from "@/lib/repos/schedule";
import { jobsRepo } from "@/lib/repos/jobs";
import { ensureSiteCoords } from "@/lib/geo";
import { keys, qk } from "@/lib/queryKeys";
import { unwrap } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const JobsMap = lazy(() => import("@/components/JobsMap"));
type MapPin = import("@/components/JobsMap").MapPin;

const STATUS_COLOR: Record<string, string> = { quote: "#94a3b8", work_order: "#2563eb", in_progress: "#f59e0b", completed: "#16a34a", invoiced: "#7c3aed", paid: "#0f766e", cancelled: "#64748b" };

/** Month calendar of all jobs (tap a day on phones to list its jobs). */
export function JobsCalendarView() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [pickedDay, setPickedDay] = useState<Date>(() => new Date());
  const gridStart = startOfWeek(month, { weekStartsOn: 1 });
  const end = addDays(endOfMonth(month), 7);
  const { data: jobs = [] } = useQuery({ queryKey: [keys.calendar, "month", month.toISOString()], queryFn: async () => unwrap(await scheduleRepo.calendarJobs(gridStart, end)) });
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const on = (d: Date) => jobs.filter((j) => j.scheduled_start && isSameDay(new Date(j.scheduled_start), d));
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button size="icon" variant="outline" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></Button>
        <h2 className="min-w-0 flex-1 text-center font-semibold">{format(month, "MMMM yyyy")}</h2>
        <Button size="sm" variant="outline" onClick={() => setMonth(startOfMonth(new Date()))}>Today</Button>
        <Button size="icon" variant="outline" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></Button>
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-lg border bg-card text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="border-b bg-muted p-1 text-center font-semibold">{d}</div>)}
        {days.map((d) => {
          const list = on(d);
          return (
            <button key={d.toISOString()} type="button" onClick={() => setPickedDay(d)} className={cn("min-h-14 border-b border-l p-1 text-left align-top sm:min-h-24", !isSameMonth(d, month) && "bg-muted/40 text-muted-foreground", isSameDay(d, pickedDay) && "ring-2 ring-inset ring-primary")}>
              <div className={cn("mb-1 font-semibold", isSameDay(d, new Date()) && "text-primary")}>{format(d, "d")}</div>
              <div className="hidden space-y-0.5 sm:block">
                {list.slice(0, 3).map((j) => <Link key={j.id} to="/jobs/$id" params={{ id: j.id }} className="block truncate rounded px-1 text-[11px] text-primary-foreground" style={{ background: STATUS_COLOR[j.status] ?? "#2563eb" }}>{format(new Date(j.scheduled_start!), "h:mma")} #{j.job_no} {j.title}</Link>)}
                {list.length > 3 && <div className="text-[11px] text-muted-foreground">+{list.length - 3} more</div>}
              </div>
              {list.length > 0 && <div className="flex gap-0.5 sm:hidden">{list.slice(0, 4).map((j) => <span key={j.id} className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_COLOR[j.status] }} />)}</div>}
            </button>
          );
        })}
      </div>
      <section className="rounded-lg border bg-card">
        <h3 className="border-b px-3 py-2 text-sm font-semibold">{format(pickedDay, "EEEE d MMM")}</h3>
        <ul className="divide-y">
          {on(pickedDay).map((j) => <li key={j.id}><Link to="/jobs/$id" params={{ id: j.id }} className="block px-3 py-2"><div className="text-xs text-primary">{format(new Date(j.scheduled_start!), "h:mm a")}</div><div className="text-sm font-medium">#{j.job_no} {j.title}</div><div className="text-xs text-muted-foreground">{j.clients?.name}</div></Link></li>)}
          {on(pickedDay).length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">Nothing booked.</li>}
        </ul>
      </section>
    </div>
  );
}

/** Map of open jobs coloured by status. */
export function JobsMapView() {
  const qc = useQueryClient();
  const from = addDays(new Date(), -30), to = addDays(new Date(), 60);
  const { data: jobs = [] } = useQuery({ queryKey: [...qk.jobs.all, "map", from.toDateString()], queryFn: () => jobsRepo.forSchedule(from, to) });
  const open = jobs.filter((j) => !["paid", "cancelled"].includes(j.status));
  const siteIds = [...new Set(open.map((j) => j.site_id).filter(Boolean) as string[])];
  const { data: sites = [] } = useQuery({ queryKey: [keys.siteCoords, siteIds.join(",")], enabled: siteIds.length > 0, queryFn: async () => (await scheduleRepo.siteCoords(siteIds)).data ?? [] });
  useEffect(() => { if (sites.some((s) => s.lat == null && s.address)) ensureSiteCoords(sites).then((n) => { if (n) qc.invalidateQueries({ queryKey: [keys.siteCoords] }); }); }, [sites, qc]);
  const pins: MapPin[] = open.flatMap((j) => { const s = sites.find((x) => x.id === j.site_id); return s?.lat != null ? [{ id: j.id, lat: s.lat, lng: s.lng!, color: STATUS_COLOR[j.status] ?? "#2563eb", label: `#${j.job_no} ${j.title}\n${j.clients?.name ?? ""}\n${j.scheduled_start ? format(new Date(j.scheduled_start), "EEE d MMM h:mm a") : "Not scheduled"}` }] : []; });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3 text-xs">{Object.entries(STATUS_COLOR).filter(([k]) => !["paid", "cancelled"].includes(k)).map(([k, c]) => <span key={k} className="flex items-center gap-1"><span className="h-3 w-3 rounded-full" style={{ background: c }} />{k.replace("_", " ")}</span>)}<span className="text-muted-foreground">{pins.length} of {open.length} jobs have a mappable address</span></div>
      <ClientOnly fallback={<div className="h-[65vh] rounded-lg border bg-muted" />}>
        <Suspense fallback={<div className="h-[65vh] rounded-lg border bg-muted" />}><JobsMap pins={pins} height="h-[65vh]" /></Suspense>
      </ClientOnly>
    </div>
  );
}

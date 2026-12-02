import { scheduleRepo } from "@/lib/repos/schedule";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, Link, ClientOnly } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { format, startOfDay, endOfDay } from "date-fns";
import { GripVertical, MapPin, Navigation } from "lucide-react";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { unwrap, useStaff } from "@/lib/data";
import { useMe } from "@/lib/auth";
import { drivingRoute, ensureSiteCoords } from "@/lib/geo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const JobsMap = lazy(() => import("@/components/JobsMap"));

export const Route = createFileRoute("/_authenticated/routes")({
  head: () => ({ meta: [{ title: "Route planner — Mr Trady" }] }),
  component: Routes,
});

function Routes() {
  const { data: me } = useMe();
  const { data: staff = [] } = useStaff();
  const qc = useQueryClient();
  const [day, setDay] = useState(format(new Date(), "yyyy-MM-dd"));
  const [who, setWho] = useState<string>("");
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const userId = who || me?.id;
  const key = ["route", day, userId];
  const { data: jobs = [] } = useQuery({
    queryKey: key,
    enabled: !!userId,
    queryFn: async () => {
      const d = new Date(`${day}T00:00`);
      const rows = unwrap(await scheduleRepo.dayRoute(userId!, d));
      return rows.sort((a, b) => (a.route_order ?? 999) - (b.route_order ?? 999) || (a.scheduled_start ?? "").localeCompare(b.scheduled_start ?? ""));
    },
  });
  const located = jobs.filter((j) => j.client_sites?.lat != null);
  const missing = jobs.filter((j) => j.client_sites?.address && j.client_sites.lat == null);
  const routeKey = located.map((j) => j.id).join(",");
  const { data: route } = useQuery({
    queryKey: [keys.osrm, routeKey],
    enabled: located.length > 1,
    staleTime: Infinity,
    queryFn: () => drivingRoute(located.map((j) => ({ lat: j.client_sites!.lat!, lng: j.client_sites!.lng! }))),
  });

  useEffect(() => {
    if (!missing.length) return;
    ensureSiteCoords(missing.map((j) => j.client_sites!)).then((n) => { if (n) qc.invalidateQueries({ queryKey: key }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing.map((j) => j.id).join(",")]);

  async function reorder(from: number, to: number) {
    if (from === to) return;
    const next = [...jobs];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x!);
    qc.setQueryData(key, next);
    const res = await Promise.all(next.map((j, idx) => scheduleRepo.setRouteOrder(j.id, idx)));
    if (res.some((r) => r.error)) toast.error("Couldn't save the new order");
    qc.invalidateQueries({ queryKey: key });
  }
  const stops = jobs.map((j) => j.client_sites?.address).filter(Boolean) as string[];
  const directions = stops.length ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(stops[stops.length - 1]!)}${stops.length > 1 ? `&waypoints=${encodeURIComponent(stops.slice(0, -1).join("|"))}` : ""}` : null;
  const legFor = (jobId: string) => { const i = located.findIndex((j) => j.id === jobId); return i > 0 ? route?.legs[i - 1] : undefined; };
  const totalMin = route?.legs.reduce((s, l) => s + l.minutes, 0) ?? 0;
  const totalKm = route?.legs.reduce((s, l) => s + l.km, 0) ?? 0;

  return (
    <>
      <PageHeader title="Route planner" subtitle="Drag stops to reorder the day. Travel times are estimates for driving." />
      <div className="grid gap-4 p-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Input type="date" className="w-44" value={day} onChange={(e) => setDay(e.target.value)} />
            {me?.isOffice && (
              <select aria-label="Staff member" className="h-9 rounded-md border bg-background px-2 text-sm" value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">Me</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
              </select>
            )}
            {directions && <Button asChild><a href={directions} target="_blank" rel="noreferrer"><Navigation /> Directions</a></Button>}
          </div>
          {route && <p className="text-sm text-muted-foreground">About {Math.floor(totalMin / 60)}h {totalMin % 60}m driving · {totalKm.toFixed(1)} km</p>}
          <ol className="space-y-2">
            {jobs.map((j, i) => {
              const leg = legFor(j.id);
              return (
                <li key={j.id}>
                  {leg && <div className="ml-4 border-l-2 border-dashed py-1 pl-4 text-xs text-muted-foreground">🚗 {leg.minutes} min · {leg.km} km</div>}
                  <div draggable onDragStart={() => setDragIdx(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (dragIdx != null) reorder(dragIdx, i); setDragIdx(null); }}
                    className={`flex cursor-grab items-center gap-3 rounded-lg border bg-card p-3 ${dragIdx === i ? "opacity-50" : ""}`}>
                    <GripVertical className="h-4 w-4 text-muted-foreground" />
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <Link to="/jobs/$id" params={{ id: j.id }} className="font-medium hover:underline">#{j.job_no} {j.title}</Link>
                      <div className="truncate text-sm text-muted-foreground">{j.scheduled_start ? format(new Date(j.scheduled_start), "h:mm a") : ""} · {j.clients?.name} · {j.client_sites?.address ?? "No address"}</div>
                    </div>
                    {j.client_sites?.address && j.client_sites.lat == null && <MapPin className="h-4 w-4 text-muted-foreground" aria-label="Finding on map" />}
                  </div>
                </li>
              );
            })}
            {jobs.length === 0 && <p className="text-muted-foreground">No scheduled jobs for this day.</p>}
          </ol>
        </div>
        <ClientOnly fallback={<div className="h-[520px] rounded-lg border bg-muted" />}>
          <Suspense fallback={<div className="h-[520px] rounded-lg border bg-muted" />}>
            <JobsMap height="h-[520px]" line={route?.line ?? null} pins={jobs.flatMap((j, i) => j.client_sites?.lat != null ? [{ id: j.id, lat: j.client_sites.lat, lng: j.client_sites.lng!, number: i + 1, label: `${i + 1}. #${j.job_no} ${j.title}\n${j.client_sites.address ?? ""}` }] : [])} />
          </Suspense>
        </ClientOnly>
      </div>
    </>
  );
}

import { scheduleRepo } from "@/lib/repos/schedule";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { addDays, format, isSameDay } from "date-fns";
import { useState } from "react";
import { MapPin, Phone, ChevronLeft, ChevronRight, Calculator, HeartPulse, BookImage, ScanLine } from "lucide-react";
import { Modal } from "@/components/Modal";
import { ChemCalculator } from "@/components/Compliance";
import { StatusPill } from "@/components/AppShell";
import { JOB_SELECT, unwrap } from "@/lib/data";
import { useMe } from "@/lib/auth";
import { STATUS_LABEL, type JobStatus } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { ClockCard } from "@/components/ClockCard";
import { GeofenceWatcher } from "@/components/GeofenceWatcher";
import { directionsUrl } from "@/components/FieldBar";

export const Route = createFileRoute("/_authenticated/my-day")({
  head: () => ({ meta: [{ title: "My Day — Mr Trady" }] }),
  component: MyDay,
});

function MyDay() {
  const { data: me } = useMe();
  const [day, setDay] = useState(() => new Date());
  const [calc, setCalc] = useState(false);
  const { data: jobs = [] } = useQuery({
    queryKey: [keys.myJobs, me?.id],
    enabled: !!me,
    queryFn: async () =>
      unwrap(await scheduleRepo.myJobs(me!.id)),
  });
  const todays = jobs.filter((j) => j.scheduled_start && isSameDay(new Date(j.scheduled_start), day)).sort((a, b) => a.scheduled_start!.localeCompare(b.scheduled_start!));
  const nextId = todays.find((j) => !["completed", "invoiced", "paid", "cancelled"].includes(j.status))?.id;

  return (
    <div className="mx-auto max-w-lg">
      <div className="bg-sidebar px-5 pb-6 pt-6 text-sidebar-foreground">
        <div className="text-sm opacity-70">G'day {me?.full_name?.split(" ")[0]}</div>
        <div className="mt-2 flex items-center justify-between">
          <Button size="icon" variant="ghost" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day"><ChevronLeft /></Button>
          <h1 className="text-2xl font-bold text-sidebar-accent-foreground">{format(day, "EEE d MMM")}</h1>
          <Button size="icon" variant="ghost" onClick={() => setDay(addDays(day, 1))} aria-label="Next day"><ChevronRight /></Button>
        </div>
        <div className="mt-1 text-center text-sm text-sidebar-primary">{todays.length} job(s)</div>
      </div>
      <div className="space-y-3 p-4">
        <ClockCard />
        {me && isSameDay(day, new Date()) && <GeofenceWatcher userId={me.id} jobs={todays} />}
        {todays.length === 0 && <p className="py-10 text-center text-muted-foreground">No jobs booked for this day.</p>}
        {todays.map((j) => (
          <div key={j.id} className={`overflow-hidden rounded-xl border bg-card shadow-sm ${j.id === nextId ? "border-primary ring-2 ring-primary/30" : ""}`}>
            {j.id === nextId && <div className="bg-primary px-4 py-1 text-xs font-semibold text-primary-foreground">Next job</div>}
            <Link to="/jobs/$id" params={{ id: j.id }} className="block p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display text-lg font-bold">{format(new Date(j.scheduled_start!), "h:mm a")}</div>
                  <div className="font-medium">#{j.job_no} {j.title}</div>
                  <div className="text-sm text-muted-foreground">{j.clients?.name}</div>
                </div>
                <StatusPill status={j.status} label={STATUS_LABEL[j.status as JobStatus]} />
              </div>
            </Link>
            <div className="grid grid-cols-2 border-t text-sm">
              <a className="flex items-center justify-center gap-1.5 py-3 text-primary" target="_blank" rel="noreferrer" href={directionsUrl(j.client_sites?.address ?? "")}>
                <MapPin className="h-4 w-4" /> Navigate
              </a>
              <a className="flex items-center justify-center gap-1.5 border-l py-3 text-primary" href={`tel:${j.clients?.phone ?? ""}`}>
                <Phone className="h-4 w-4" /> Call
              </a>
            </div>
          </div>
        ))}
        <section aria-label="Field toolbox" className="pt-2">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Toolbox</h2>
          <div className="grid grid-cols-4 gap-2 text-xs font-medium">
            <button onClick={() => setCalc(true)} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border bg-card hover:bg-accent"><Calculator className="h-5 w-5 text-primary" />Mix calc</button>
            <Link to="/preferences" className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border bg-card text-center hover:bg-accent"><HeartPulse className="h-5 w-5 text-primary" />Medical card</Link>
            <Link to="/catalog" className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border bg-card hover:bg-accent"><BookImage className="h-5 w-5 text-primary" />Price book</Link>
            <Link to="/scan" className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border bg-card hover:bg-accent"><ScanLine className="h-5 w-5 text-primary" />Scan</Link>
          </div>
        </section>
      </div>
      <Modal open={calc} onClose={() => setCalc(false)} title="Chemical mix calculator"><ChemCalculator /></Modal>
    </div>
  );
}

import { Link } from "@/lib/navigation";
import { addDays, format, isSameDay } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AgendaJob = { id: string; job_no: number; title: string; status?: string; scheduled_start: string | null; scheduled_end?: string | null; assigned_to: string | null; clients?: { name: string | null } | null };
export type AgendaRow = { id: string | null; name: string; color?: string | null };

/**
 * Phone schedule (ServiceM8/Jobber style): one day at a time, each person as a section
 * with their jobs as big tappable cards, plus the unscheduled list. Tap "Move" then a person to place.
 */
export function DayAgenda({ day, onDay, rows, jobs, unscheduled, picked, onPick, onPlace }: {
  day: Date; onDay: (d: Date) => void; rows: AgendaRow[]; jobs: AgendaJob[]; unscheduled: AgendaJob[];
  picked: string | null; onPick: (id: string | null) => void; onPlace: (staffId: string | null, day: Date) => void;
}) {
  const today = isSameDay(day, new Date());
  const forRow = (r: AgendaRow) => jobs
    .filter((j) => j.scheduled_start && (j.assigned_to ?? null) === (r.id || null) && new Date(j.scheduled_start) < addDays(day, 1) && new Date(j.scheduled_end ?? j.scheduled_start) >= day)
    .sort((a, b) => a.scheduled_start!.localeCompare(b.scheduled_start!));
  return (
    <div className="space-y-3 p-3 md:hidden">
      <div className="sticky top-0 z-10 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border bg-card p-2">
        <Button size="icon" variant="outline" aria-label="Previous day" onClick={() => onDay(addDays(day, -1))}><ChevronLeft /></Button>
        <button className="min-w-0 text-center" onClick={() => onDay(new Date(new Date().setHours(0, 0, 0, 0)))}>
          <div className="truncate font-semibold">{format(day, "EEEE d MMM")}</div>
          <div className="text-xs text-muted-foreground">{today ? "Today" : "Tap for today"}</div>
        </button>
        <Button size="icon" variant="outline" aria-label="Next day" onClick={() => onDay(addDays(day, 1))}><ChevronRight /></Button>
      </div>
      {picked && <div className="flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Tap "Place here" on a person to book it on {format(day, "EEE d MMM")}. <button className="ml-auto underline" onClick={() => onPick(null)}>Cancel</button></div>}
      {rows.map((r) => {
        const list = forRow(r);
        return (
          <section key={r.id ?? "none"} className="rounded-lg border bg-card">
            <header className="flex items-center gap-2 border-b px-3 py-2">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.color || "var(--muted-foreground)" }} />
              <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{r.name}</h3>
              <span className="text-xs text-muted-foreground">{list.length} job{list.length === 1 ? "" : "s"}</span>
              {picked && <Button size="sm" onClick={() => { onPlace(r.id || null, day); onPick(null); }}>Place here</Button>}
            </header>
            {list.length === 0 ? <p className="px-3 py-3 text-xs text-muted-foreground">Free all day</p> : (
              <ul className="divide-y">
                {list.map((j) => <AgendaCard key={j.id} j={j} picked={picked === j.id} onPick={onPick} />)}
              </ul>
            )}
          </section>
        );
      })}
      <section className="rounded-lg border bg-card">
        <header className="border-b px-3 py-2 text-sm font-semibold">Not scheduled ({unscheduled.length})</header>
        {unscheduled.length === 0 ? <p className="px-3 py-3 text-xs text-muted-foreground">All jobs are booked in.</p> : <ul className="divide-y">{unscheduled.map((j) => <AgendaCard key={j.id} j={j} picked={picked === j.id} onPick={onPick} />)}</ul>}
      </section>
    </div>
  );
}

function AgendaCard({ j, picked, onPick }: { j: AgendaJob; picked: boolean; onPick: (id: string | null) => void }) {
  return (
    <li className={cn("flex items-center gap-2 px-3 py-2", picked && "bg-primary/10")}>
      <Link to="/jobs/$id" params={{ id: j.id }} className="min-w-0 flex-1">
        <div className="text-xs font-medium text-primary">{j.scheduled_start ? `${format(new Date(j.scheduled_start), "h:mm a")}${j.scheduled_end ? ` – ${format(new Date(j.scheduled_end), "h:mm a")}` : ""}` : "No time yet"}</div>
        <div className="truncate text-sm font-semibold">#{j.job_no} {j.title}</div>
        {j.clients?.name && <div className="truncate text-xs text-muted-foreground">{j.clients.name}</div>}
      </Link>
      <Button size="sm" variant={picked ? "default" : "outline"} className="shrink-0" onClick={() => onPick(picked ? null : j.id)}>{picked ? "Picked" : "Move"}</Button>
    </li>
  );
}

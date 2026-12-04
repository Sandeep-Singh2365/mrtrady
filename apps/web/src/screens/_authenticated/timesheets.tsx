import { backOfficeRepo } from "@/lib/repos/backOffice";
import { keys } from "@/lib/queryKeys";
import { useStaff } from "@/lib/data";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format, startOfWeek, addDays } from "date-fns";
import { toast } from "@/lib/toast";
import { save } from "@/lib/save";
import { PageHeader } from "@/components/AppShell";
import { Table } from "@/components/Kit";
import { ClockCard } from "@/components/ClockCard";
import { fetchAll } from "@/lib/data";
import { readPage } from "@mrtrady/domain/paging";
import { usePagedQuery } from "@/lib/use-paged-query";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { useMe } from "@/lib/auth";
import { downloadCsv, timesheetHours } from "@mrtrady/domain/accounting";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/timesheets")({
  head: () => ({ meta: [{ title: "Timesheets — Mr Trady" }, { name: "description", content: "Manage timesheets for your trade business in Mr Trady." }, { property: "og:title", content: "Timesheets — Mr Trady" }, { property: "og:description", content: "Manage timesheets for your trade business." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Timesheets,
});

function Timesheets() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [week, setWeek] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const end = addDays(week, 7);
  const [person, setPerson] = useState("");
  const { data: people = [] } = useStaff();
  const pg = usePagedQuery("timesheets", { week: week.toISOString(), person }, (a, b) => {
    return backOfficeRepo.timesheetsPage({ week, end, person }, a, b);
  });
  const data = pg.rows;
  async function exportWeek() {
    try {
      const rows = await fetchAll((a, b) => backOfficeRepo.timesheetsRange(week, end, a, b));
      downloadCsv("timesheets", rows.map((t) => ({ staff: t.profiles?.full_name, type: t.kind, start: t.clock_in, end: t.clock_out, break_min: t.break_minutes, hours: timesheetHours(t), approved: t.approved })));
    } catch (e) { toast.error((e as Error).message); }
  }
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.timesheets] }); qc.invalidateQueries({ queryKey: [keys.timesheetTotals] }); };
  // Whole-week totals for everyone (or the chosen person), added up by the database, not just this page.
  const { data: weekTotals = [] } = useQuery({ queryKey: [keys.timesheetTotals, week.toISOString(), person], queryFn: async () => { const r = await backOfficeRepo.weekTotals(week, end, person); if (r.error) throw r.error; return r.data ?? []; } });
  const pageHours = data.reduce((s, t) => s + timesheetHours(t), 0);

  return (
    <>
      <PageHeader
        title="Timesheets"
        subtitle={`Week of ${format(week, "d MMM yyyy")}`}
        actions={
          <>
            <Button variant="outline" onClick={() => setWeek(addDays(week, -7))}>← Prev</Button>
            <Button variant="outline" onClick={() => setWeek(addDays(week, 7))}>Next →</Button>
            {me?.isOffice && <Button variant="outline" onClick={async () => { if (await save(backOfficeRepo.approveWeek(week, end), "Week approved")) refresh(); }}>Approve week</Button>}
            <Button onClick={exportWeek}>Payroll CSV</Button>
          </>
        }
      />
      <div className="space-y-4 p-6">
        <ClockCard />
        <select aria-label="Person" className="h-9 rounded-md border bg-background px-2 text-sm" value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Everyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select>
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <div className="flex flex-wrap gap-3">
          <span className="w-full text-sm font-medium">Week totals (all entries)</span>
          {weekTotals.map((t) => <div key={t.user_id} className="rounded-lg border bg-card px-4 py-2 text-sm"><b>{t.full_name}</b>: {Number(t.hours).toFixed(2)}h <span className="text-xs text-muted-foreground">({t.entries})</span></div>)}
          {weekTotals.length === 0 && <span className="text-sm text-muted-foreground">No time this week.</span>}
          <span className="w-full text-xs text-muted-foreground">Rows shown below: {pageHours.toFixed(2)}h on this page.</span>
        </div>
        <Table
          head={["Staff", "Type", "Start", "End", "Break (min)", "Hours", "Approved"]}
          rows={data.map((t) => [
            t.profiles?.full_name,
            t.kind,
            format(new Date(t.clock_in), "EEE d MMM h:mm a"),
            t.clock_out ? format(new Date(t.clock_out), "h:mm a") : "on now",
            me?.isOffice && !t.approved ? <Input key="b" type="number" className="w-20" defaultValue={t.break_minutes} onBlur={async (e) => { if (await save(backOfficeRepo.updateTimesheet(t.id, { break_minutes: Number(e.target.value) }), "Break saved")) refresh(); }} /> : t.break_minutes,
            timesheetHours(t).toFixed(2),
            me?.isOffice ? <input key="a" type="checkbox" aria-label="Approved" checked={t.approved} onChange={async (e) => { if (await save(backOfficeRepo.updateTimesheet(t.id, { approved: e.target.checked }))) refresh(); }} /> : t.approved ? "Yes" : "No",
          ])}
        />
        <Pager {...pg} />
      </div>
    </>
  );
}

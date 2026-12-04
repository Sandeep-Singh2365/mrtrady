import { keys } from "@/lib/queryKeys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { useMe } from "@/lib/auth";
import { timesheetHours } from "@mrtrady/domain/accounting";
import { Button } from "@/components/ui/button";
import { timesheetsRepo } from "@/lib/repos/timesheets";

export function ClockCard() {
  const { data: me } = useMe(); const qc = useQueryClient();
  const { data: open } = useQuery({ queryKey: [keys.myOpenTimesheet, me?.id], enabled: !!me, queryFn: () => timesheetsRepo.open(me!.id) });
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.myOpenTimesheet] }); qc.invalidateQueries({ queryKey: [keys.timesheets] }); };
  async function clock(kind?: string) { try { await timesheetsRepo.clock(me!.id, open?.id ?? null, kind); refresh(); } catch (e) { toast.error((e as Error).message); } }
  async function addBreak() { if (!open) return; try { await timesheetsRepo.addBreak(open.id, open.break_minutes + 15); refresh(); } catch (e) { toast.error((e as Error).message); } }
  return <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4"><div className="flex-1 text-sm">{open ? <>On the clock ({open.kind}) since <b>{format(new Date(open.clock_in), "h:mm a")}</b> · {timesheetHours(open)}h · breaks {open.break_minutes}m</> : "You're off the clock."}</div>{open ? <><Button variant="outline" size="sm" onClick={addBreak}>+15 min break</Button><Button variant="destructive" size="sm" onClick={() => clock()}>Clock off</Button></> : <><Button size="sm" onClick={() => clock("work")}>Clock on</Button><Button variant="outline" size="sm" onClick={() => clock("travel")}>Start travel</Button></>}</div>;
}

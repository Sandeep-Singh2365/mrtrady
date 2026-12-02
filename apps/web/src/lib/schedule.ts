import { toast } from "@/lib/toast";
import { supabase } from "@/integrations/supabase/client";

type Clash = { id: string; job_no: number; title: string; start: string };

/** Clash message shown before double-booking a tech. */
export function clashMessage(clashes: Clash[]) {
  const list = clashes.slice(0, 3).map((c) => `#${c.job_no} ${c.title}`).join(", ");
  return `This overlaps ${clashes.length} other job(s) for the same person (${list}${clashes.length > 3 ? "…" : ""}). Book anyway?`;
}

/**
 * Reschedule (or unschedule with start = null) through the database so the clash check,
 * activity entry and optional client notice always happen together.
 */
export async function rescheduleJob(o: { jobId: string; start: Date | null; end?: Date | null; assignee: string | null; notify?: boolean; force?: boolean; quiet?: boolean }): Promise<boolean> {
  const args = { _job: o.jobId, _start: o.start?.toISOString() ?? null, _end: o.end?.toISOString() ?? null, _assignee: o.assignee, _notify: !!o.notify, _force: !!o.force };
  const { data, error } = await supabase.rpc("reschedule_job", args as never);
  if (error) { toast.error(error.message); return false; }
  const r = data as { ok: boolean; clashes: Clash[] };
  if (!r.ok) {
    if (!confirm(clashMessage(r.clashes))) return false;
    return rescheduleJob({ ...o, force: true });
  }
  if (!o.quiet) toast.success(o.start ? `Rescheduled${o.notify ? " — client notice queued" : ""}` : "Job unscheduled");
  return true;
}

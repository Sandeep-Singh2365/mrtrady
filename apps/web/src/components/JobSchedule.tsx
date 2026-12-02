import { useState } from "react";
import { useNavigate } from "@/compat/router";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { workflows } from "@/lib/repos/workflows";
import { invalidateFor } from "@/lib/queryKeys";
import { rescheduleJob } from "@/lib/schedule";
import { useStaff } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type J = { id: string; job_no: number; title: string; scheduled_start: string | null; scheduled_end: string | null; assigned_to: string | null };
const local = (iso: string | null) => (iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "");

/** Reschedule, unschedule, duplicate and follow-up visit actions for one job. */
export function JobScheduleActions({ job }: { job: J }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: staff = [] } = useStaff();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ start: local(job.scheduled_start), end: local(job.scheduled_end), who: job.assigned_to ?? "", notify: false });
  const refresh = () => invalidateFor(qc, "job", { id: job.id });

  async function save() {
    const ok = await rescheduleJob({ jobId: job.id, start: f.start ? new Date(f.start) : null, end: f.end ? new Date(f.end) : null, assignee: f.who || null, notify: f.notify });
    if (ok) { setOpen(false); refresh(); }
  }
  async function copy(followUp: boolean) {
    try { const id = await workflows.duplicateJob(job.id, followUp); toast.success(followUp ? "Follow-up job created" : "Job duplicated"); navigate({ to: "/jobs/$id", params: { id } }); }
    catch (e) { toast.error((e as Error).message); }
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => { setF({ start: local(job.scheduled_start), end: local(job.scheduled_end), who: job.assigned_to ?? "", notify: false }); setOpen(true); }}>Reschedule</Button>
      <Button size="sm" variant="ghost" onClick={() => copy(true)}>Follow-up visit</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Reschedule job #{job.job_no}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label htmlFor="rs-start">Start</Label><Input id="rs-start" type="datetime-local" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="rs-end">Finish</Label><Input id="rs-end" type="datetime-local" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="rs-who">Assigned to</Label>
              <select id="rs-who" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.who} onChange={(e) => setF({ ...f, who: e.target.value })}>
                <option value="">Unassigned</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.notify} onChange={(e) => setF({ ...f, notify: e.target.checked })} /> Let the client know (email or text)</label>
            <div className="flex flex-wrap gap-2">
              <Button disabled={!f.start} onClick={save}>Save new time</Button>
              {job.scheduled_start && <Button variant="outline" onClick={async () => { if (await rescheduleJob({ jobId: job.id, start: null, assignee: f.who || null })) { setOpen(false); refresh(); } }}>Unschedule</Button>}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

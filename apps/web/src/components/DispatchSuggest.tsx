import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Wand2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { useStaff } from "@/lib/data";
import { dispatchRepo, fieldPlusRepo } from "@/lib/repos/fieldPlus";
import { staffLocationsRepo } from "@/lib/repos/staffLocations";
import { rankTechs, type Suggestion } from "@/lib/dispatchScore";
import { rescheduleJob } from "@/lib/schedule";
import { invalidateFor } from "@/lib/queryKeys";
import { Button } from "@/components/ui/button";

/** "Suggest a tech": nearest free person with valid licences, computed on this device. */
export function DispatchSuggest({ job }: { job: { id: string; site_id: string | null; scheduled_start: string | null; scheduled_end: string | null; category: string | null } }) {
  const qc = useQueryClient();
  const { data: staff = [] } = useStaff();
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [busy, setBusy] = useState(false);
  async function suggest() {
    setBusy(true);
    try {
      const [locs, booked, expired, site] = await Promise.all([staffLocationsRepo.latest(), dispatchRepo.bookedMinutes(job.scheduled_start ? new Date(job.scheduled_start) : new Date()), dispatchRepo.expiredLicenceUsers(), job.site_id ? fieldPlusRepo.siteCoords(job.site_id) : null]);
      const s = site?.lat != null && site.lng != null ? { lat: site.lat, lng: site.lng } : null;
      setList(rankTechs(staff.filter((x) => x.active !== false).map((x) => { const l = locs.find((p) => p.user_id === x.id); return { id: x.id, name: x.full_name, pos: l ? { lat: l.lat, lng: l.lng } : null, busyMinutes: booked.get(x.id) ?? 0, licenceOk: !expired.has(x.id) }; }), s).slice(0, 3));
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  async function assign(id: string) {
    const ok = await rescheduleJob({ jobId: job.id, start: job.scheduled_start ? new Date(job.scheduled_start) : null, end: job.scheduled_end ? new Date(job.scheduled_end) : null, assignee: id, quiet: true });
    if (ok) { toast.success("Assigned"); invalidateFor(qc, "job", { id: job.id }); setList(null); }
  }
  return (
    <div className="space-y-2">
      <Button size="sm" variant="outline" onClick={suggest} disabled={busy}><Wand2 /> {busy ? "Thinking…" : "Suggest a tech"}</Button>
      {list && (list.length ? list.map((t) => (
        <div key={t.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
          <div><b>{t.name}</b><div className="text-xs text-muted-foreground">{t.reasons.join(" · ")}</div></div>
          <Button size="sm" onClick={() => assign(t.id)}>Assign</Button>
        </div>
      )) : <p className="text-sm text-muted-foreground">No one available with valid licences.</p>)}
    </div>
  );
}

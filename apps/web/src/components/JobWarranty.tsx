import { keys } from "@/lib/queryKeys";
import { Link, useNavigate } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { addMonths, format } from "date-fns";
import { toast } from "@/lib/toast";
import { jobDetailRepo } from "@/lib/repos/fieldWork";
import { inWarranty } from "@mrtrady/domain/phase5b";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type J = { id: string; job_no: number; title: string; client_id: string | null; site_id: string | null; warranty_until: string | null; callback_of: string | null; completed_at: string | null };

/** Warranty end date, callback links and "Log callback" for a job. */
export function JobWarranty({ job, isOffice, onChange }: { job: J; isOffice: boolean; onChange: () => void }) {
  const navigate = useNavigate();
  const { data: rel } = useQuery({
    queryKey: [keys.jobCallbacks, job.id],
    queryFn: async () => {
      const [orig, kids] = await Promise.all([
        job.callback_of ? jobDetailRepo.byIdLite(job.callback_of) : Promise.resolve({ data: null }),
        jobDetailRepo.callbacksOf(job.id),
      ]);
      return { orig: orig.data, kids: kids.data ?? [] };
    },
  });
  async function setWarranty(v: string | null) {
    const { error } = await jobDetailRepo.update(job.id, { warranty_until: v });
    if (error) toast.error(error.message); else onChange();
  }
  async function logCallback() {
    const r = await jobDetailRepo.insert({ client_id: job.client_id, site_id: job.site_id, title: `Callback: ${job.title}`, callback_of: job.id, status: "work_order", badges: ["Callback", ...(inWarranty(job.warranty_until) ? ["Warranty"] : [])] });
    if (r.error) { toast.error(r.error.message); return; }
    await jobDetailRepo.log({ job_id: job.id, message: `Callback logged as job` });
    navigate({ to: "/jobs/$id", params: { id: r.data.id } });
  }
  const covered = inWarranty(job.warranty_until);
  return (
    <section className="space-y-2 rounded-lg border bg-card p-5 text-sm">
      <h3 className="font-semibold">Warranty & callbacks</h3>
      {rel?.orig && <p>This is a callback for <Link to="/jobs/$id" params={{ id: rel.orig.id }} className="text-primary hover:underline">#{rel.orig.job_no} {rel.orig.title}</Link></p>}
      <div className="flex flex-wrap items-center gap-2">
        <span>Warranty until</span>
        <Input type="date" className="w-40" disabled={!isOffice} defaultValue={job.warranty_until ?? ""} key={job.warranty_until} onBlur={(e) => e.target.value !== (job.warranty_until ?? "") && setWarranty(e.target.value || null)} />
        {isOffice && [12, 24, 60].map((m) => <Button key={m} size="sm" variant="outline" onClick={() => setWarranty(format(addMonths(job.completed_at ? new Date(job.completed_at) : new Date(), m), "yyyy-MM-dd"))}>{m / 12} yr</Button>)}
        {job.warranty_until && <span className={covered ? "font-semibold text-success" : "text-muted-foreground"}>{covered ? "Covered" : "Expired"}</span>}
      </div>
      {rel && rel.kids.length > 0 && <p>Callbacks: {rel.kids.map((k) => <Link key={k.id} to="/jobs/$id" params={{ id: k.id }} className="mr-2 text-primary hover:underline">#{k.job_no}</Link>)}</p>}
      {isOffice && <Button size="sm" variant="outline" onClick={logCallback}>Log a callback</Button>}
    </section>
  );
}

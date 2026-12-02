import { accountRepo } from "@/lib/repos/account";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Printer } from "lucide-react";
import { JOB_SELECT, signedUrl, unwrap, useSettings } from "@/lib/data";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/jobs_/$id/report")({
  head: () => ({ meta: [{ title: "Job report — Mr Trady" }] }),
  component: Report,
});

function Report() {
  const { id } = Route.useParams();
  const { data: s } = useSettings();
  const { data } = useQuery({
    queryKey: [keys.jobReport, id],
    queryFn: async () => {
      const { job, notes, photos, time, forms } = await accountRepo.jobReport(id);
      return {
        job, notes: notes.data ?? [], forms: forms.data ?? [],
        photos: await Promise.all((photos.data ?? []).map((p) => signedUrl(p.path))),
        sig: job.signature_url ? await signedUrl(job.signature_url) : null,
        mins: (time.data ?? []).reduce((a, t) => a + ((t.ended_at ? new Date(t.ended_at).getTime() : Date.now()) - new Date(t.started_at).getTime()) / 60000, 0),
      };
    },
  });
  if (!data) return <div className="p-6 text-muted-foreground">Loading…</div>;
  const { job } = data;
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <div className="no-print flex justify-end"><Button onClick={() => window.print()}><Printer /> Print / PDF</Button></div>
      <div className="space-y-6 rounded-lg border bg-card p-8">
        <div className="flex justify-between">
          <div><div className="font-display text-2xl font-bold">{s?.name}</div><div className="text-sm text-muted-foreground">{s?.phone} {s?.email}</div></div>
          <div className="text-right"><div className="font-display text-xl font-bold uppercase text-primary">Job report</div><div className="text-sm">#{job.job_no}</div>{job.completed_at && <div className="text-sm text-muted-foreground">Completed {format(new Date(job.completed_at), "d MMM yyyy")}</div>}</div>
        </div>
        <div><div className="text-lg font-semibold">{job.title}</div><div className="text-sm text-muted-foreground">{job.clients?.name} · {job.client_sites?.address}</div><p className="mt-2 whitespace-pre-wrap text-sm">{job.description}</p></div>
        <div className="text-sm"><b>Technician:</b> {job.profiles?.full_name ?? "—"} · <b>Time on site:</b> {Math.floor(data.mins / 60)}h {Math.round(data.mins % 60)}m</div>
        {data.notes.length > 0 && <div><h3 className="font-semibold">Work notes</h3><ul className="mt-1 list-disc pl-5 text-sm">{data.notes.map((n, i) => <li key={i}>{n.body}</li>)}</ul></div>}
        {data.forms.map((f, i) => {
          const a = (f.answers ?? {}) as Record<string, unknown>;
          return (
            <div key={i}><h3 className="font-semibold">{f.forms?.name}</h3>
              <table className="mt-1 w-full text-sm"><tbody className="divide-y">
                {[...(f.forms?.form_fields ?? [])].sort((x, y) => x.sort - y.sort).map((q) => <tr key={q.id}><td className="py-1">{q.label}</td><td className="py-1 text-right font-medium">{a[q.id] === true ? "✓" : a[q.id] === false || a[q.id] == null ? "—" : String(a[q.id])}</td></tr>)}
              </tbody></table>
            </div>
          );
        })}
        {data.photos.length > 0 && <div><h3 className="font-semibold">Photos</h3><div className="mt-2 grid grid-cols-3 gap-2">{data.photos.map((u, i) => <img key={i} src={u} alt="Job photo" className="aspect-square w-full rounded object-cover" />)}</div></div>}
        {data.sig && <div><h3 className="font-semibold">Client sign-off</h3><img src={data.sig} alt="Signature" className="h-24" /><div className="text-sm text-muted-foreground">{job.signed_by}</div></div>}
      </div>
    </div>
  );
}

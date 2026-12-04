import { jobScreenRepo } from "@/lib/repos/jobDetail";
import { CustomFields } from "@/components/CustomFields";
import { DivisionPicker } from "@/components/DivisionPicker";
import { PdfForms } from "@/components/PdfForms";
import { orgPath } from "@/lib/data";
import { createFileRoute, Link, useNavigate } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format, formatDistanceStrict } from "date-fns";
import { toast } from "@/lib/toast";
import { Camera, MapPin, Phone, Play, Square } from "lucide-react";
import { saveOrQueue } from "@/lib/offline";
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { SendButton } from "@/components/SendDocument";
import { JobScheduleActions } from "@/components/JobSchedule";
import { DispatchSuggest } from "@/components/DispatchSuggest";
import { SignaturePad } from "@/components/SignaturePad";
import { JOB_SELECT, logActivity, signedUrl, unwrap, useStaff, useSettings } from "@/lib/data";
import { useMe } from "@/lib/auth";
import { workflows } from "@/lib/repos/workflows";
import { cachedRead } from "@/lib/offline-cache";
import { invalidateFor, keys } from "@/lib/queryKeys";
import { nextStatuses, STATUS_LABEL, type JobStatus } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { JobCosts, JobForms, JobRecurring } from "@/components/JobExtras";
import { ShareLink } from "@/components/Kit";
import { getPosition, useArrival, useLocationSharing } from "@/lib/location";
import { fieldPlusRepo } from "@/lib/repos/fieldPlus";
import { LocationIndicator } from "@/components/LocationIndicator";
import { Input } from "@/components/ui/input";
import { Attachments, JobMeta, PhotoMarkup, useMyPermissions } from "@/components/JobPhase4";
import { hasSafetyToday, PreStartSignoff, SafetyCheck, VoiceMemos } from "@/components/JobPhase5";
import { JobDiagrams } from "@/components/SiteDiagram";
import { Label } from "@/components/ui/label";
import { JobWarranty } from "@/components/JobWarranty";
import { FieldBar } from "@/components/FieldBar";
import { PHOTO_TAGS, normaliseTag, type PhotoTag } from "@/lib/booking";
import { JobDiary } from "@/components/JobDiary";
import { JobCompliance } from "@/components/Compliance";
import { JobProgress } from "@/components/JobProgress";
import { nextAction } from "@/lib/jobLifecycle";
import { materialsRepo } from "@/lib/repos/fieldWork";
import { ServicesPricingCard } from "@/components/ServicesPricing";
import { NoteBadge, QuickNote } from "@/components/QuickNote";

export const Route = createFileRoute("/_authenticated/jobs/$id")({
  head: () => ({ meta: [{ title: "Job — Mr Trady" }] }),
  component: JobPage,
});

type JobTab = "overview" | "work" | "time" | "money" | "safety";
const TABS: { key: JobTab; label: string; office?: boolean }[] = [
  { key: "overview", label: "Overview" }, { key: "work", label: "Notes & photos" }, { key: "time", label: "Time & materials" },
  { key: "money", label: "Money", office: true }, { key: "safety", label: "Safety & compliance" },
];

const toLocal = (d: string | null) => (d ? format(new Date(d), "yyyy-MM-dd'T'HH:mm") : "");

function JobPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const { data: staff = [] } = useStaff();
  const { data: settings } = useSettings();
  const key = ["job", id];
  const { data, isLoading } = useQuery({
    queryKey: key,
    enabled: !!me,
    queryFn: () => cachedRead({ userId: me?.id, orgId: me?.orgId }, key, async () => {
      const { job, notes, photos, time, activity } = await jobScreenRepo.load(id);
      const photoUrls = await Promise.all((photos.data ?? []).map(async (p) => ({ ...p, url: await signedUrl(p.path) })));
      const sigUrl = job.signature_url ? await signedUrl(job.signature_url) : null;
      return { job, notes: notes.data ?? [], photos: photoUrls, time: time.data ?? [], activity: activity.data ?? [], sigUrl };
    }),
  });
  const [signer, setSigner] = useState("");
  const [markup, setMarkup] = useState<string | null>(null);
  const [photoTag, setPhotoTag] = useState<PhotoTag>("Before");
  const [uploading, setUploading] = useState<string | null>(null);
  const [photoFilter, setPhotoFilter] = useState<PhotoTag | "All">("All");
  const [tab, setTab] = useState<JobTab>("overview");
  const [completeOpen, setCompleteOpen] = useState(false);
  const [acting, setActing] = useState(false);
  const { data: perms } = useMyPermissions(me?.id, !!me?.isOffice);
  const onSiteNow = !!data?.time.find((t) => !t.ended_at && t.user_id === me?.id);
  const travelling = !onSiteNow && !!data?.job.on_my_way_at && data.job.assigned_to === me?.id && data.job.status !== "completed" && Date.now() - new Date(data.job.on_my_way_at).getTime() < 3 * 3600_000;
  const siteId = data?.job.site_id ?? null;
  const { data: siteGeo } = useQuery({ queryKey: [keys.diary, "site-geo", siteId], enabled: travelling && !!siteId, queryFn: () => fieldPlusRepo.siteCoords(siteId!) });
  useArrival(siteGeo?.lat != null && siteGeo?.lng != null ? { lat: siteGeo.lat, lng: siteGeo.lng } : null, travelling, () => toast("You've arrived at the site — tap Check in to start", { duration: 15000 }));
  useLocationSharing(me?.id, onSiteNow || travelling, travelling ? 30_000 : 180_000, { jobId: id, status: travelling ? "on_my_way" : "on_site" });

  if (isLoading || !data) return <div className="p-6 text-muted-foreground">Loading…</div>;
  const { job } = data;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: [keys.jobs] });
  };

  async function update(patch: TablesUpdate<"jobs">, msg?: string) {
    const { error } = await jobScreenRepo.update(id, patch);
    if (error) { toast.error(error.message); return; }
    if (msg) await logActivity(id, msg);
    refresh();
  }

  const openTimer = data.time.find((t) => !t.ended_at && t.user_id === me?.id);

  async function startTimer() {
    if (!(await hasSafetyToday(id))) { setTab("safety"); toast.error("Do today's safety check first — it's open below"); return; }
    const pos = await getPosition();
    await jobScreenRepo.startTimer(id, pos?.coords.latitude ?? null, pos?.coords.longitude ?? null);
    if (job.status === "work_order") await update({ status: "in_progress" });
    refresh();
  }
  async function stopTimer() {
    if (!openTimer) return;
    await jobScreenRepo.stopTimer(openTimer.id);
    refresh();
  }
  async function upload(file: File) {
    const path = await orgPath(`${id}/${Date.now()}-${file.name}`);
    const r = await saveOrQueue({ kind: "photo", jobId: id, path, blob: file, contentType: file.type || "image/jpeg", tag: photoTag });
    if (r !== "saved" && r !== "queued") { toast.error(r); return; }
    if (r === "queued") { toast.info("No signal — photo kept on this phone and will upload when you're back online"); return; }
    refresh();
  }
  async function saveSig(blob: Blob) {
    const path = await orgPath(`${id}/signature-${Date.now()}.png`);
    const up = await jobScreenRepo.uploadFile(path, blob, "image/png");
    if (up.error) { toast.error(up.error.message); return; }
    await update({ signature_url: path, signed_by: signer || null }, `Signed off by ${signer || "client"}`);
    toast.success("Signature saved");
  }

  async function createDoc(kind: "quote" | "invoice") {
    if (kind === "quote") {
      let quoteId: string;
      try { quoteId = await workflows.quoteFromJob(id); } catch (e) { toast.error(e); return; }
      invalidateFor(qc, "quote", { id: quoteId, jobId: id });
      navigate({ to: "/quotes/$id", params: { id: quoteId } });
    } else {
      // One transaction: labour + un-invoiced materials, materials marked invoiced, job moved to invoiced.
      try {
        const invoiceId = await workflows.invoiceJob(id, settings?.payment_terms_days);
        invalidateFor(qc, "invoice", { id: invoiceId, jobId: id });
        toast.success("Invoice created");
        navigate({ to: "/invoices/$id", params: { id: invoiceId } });
      } catch (e) { toast.error((e as Error).message); }
    }
  }

  const status = job.status as JobStatus;
  const canInvoice = !!me?.isOffice || !!perms?.finance;
  const action = nextAction(status, { scheduled: !!job.scheduled_start, office: !!me?.isOffice, onSite: !!openTimer, canInvoice });
  async function runAction() {
    if (!action) return;
    setActing(true);
    try {
      if (action.kind === "book") await update({ status: "work_order" }, "Booked in");
      else if (action.kind === "schedule") { setTab("overview"); document.getElementById("job-scheduling")?.scrollIntoView({ behavior: "smooth", block: "center" }); (document.getElementById("job-start") as HTMLInputElement | null)?.focus(); }
      else if (action.kind === "start") await startTimer();
      else if (action.kind === "complete") setCompleteOpen(true);
      else if (action.kind === "invoice") await createDoc("invoice");
      else if (action.kind === "payment") { const inv = await jobScreenRepo.latestInvoice(id); if (inv) navigate({ to: "/invoices/$id", params: { id: inv } }); else toast.error("No invoice found for this job"); }
      else if (action.kind === "reopen") await update({ status: "work_order" }, "Job reopened");
    } finally { setActing(false); }
  }
  const totalMins = data.time.reduce((s, t) => s + ((t.ended_at ? new Date(t.ended_at).getTime() : Date.now()) - new Date(t.started_at).getTime()) / 60000, 0);

  return (
    <>
      <PageHeader
        title={`#${job.job_no} ${job.title}`}
        subtitle={job.clients?.name ?? "No client"}
        actions={
          <>
            <StatusPill status={status} label={STATUS_LABEL[status]} />
            {nextStatuses(status)
              .filter((s) => me?.isOffice || ["in_progress", "completed"].includes(s))
              .map((s) => (
                <Button key={s} size="sm" variant="outline" onClick={() => s === "completed" ? setCompleteOpen(true) : update({ status: s }, `Status → ${STATUS_LABEL[s]}`)}>
                  Mark {STATUS_LABEL[s]}
                </Button>
              ))}
            {me?.isOffice && <SendButton size="sm" variant="outline" label="Send job" target={{ kind: "job", id, path: `/track/${job.track_token}`, number: `#${job.job_no}`, client: job.clients, businessName: settings?.name }} />}
            {me?.isOffice && <Button size="sm" variant="secondary" onClick={() => job.client_id ? createDoc("quote") : toast.error("Add a client to this job first")}>Create quote</Button>}
            {me?.isOffice && <Button size="sm" onClick={() => createDoc("invoice")}>Create invoice</Button>}
            <span className="hidden sm:contents">
            <Button size="sm" variant="ghost" asChild><Link to="/jobs/$id/report" params={{ id }}>Job sheet PDF</Link></Button>
            {me?.isOffice && <JobScheduleActions job={job} />}
            {me?.isOffice && <DispatchSuggest job={job} />}
            {me?.isOffice && (
              <>
                <ShareLink path={`/feedback/${job.feedback_token}`} label="Feedback link" />
              </>
            )}
            </span>
          </>
        }
      />
      <div className="space-y-3 px-4 pt-4 sm:px-6">
        <JobProgress status={status} action={action} busy={acting} onAction={runAction} />
        <LocationIndicator active={onSiteNow || travelling} />
        <FieldBar job={job} techName={me?.full_name} canInvoice={canInvoice} dueDays={settings?.payment_terms_days} onChange={refresh} completeOpen={completeOpen} onCompleteOpenChange={setCompleteOpen} trackedMinutes={totalMins} onSign={async (blob, name) => { const path = await orgPath(`${id}/signature-${Date.now()}.png`); const up = await jobScreenRepo.uploadFile(path, blob, "image/png"); if (up.error) { toast.error(up.error.message); return; } await update({ signature_url: path, signed_by: name || null }, `Signed off on completion by ${name || "client"}`); toast.success("Signature saved"); }} />
        <div role="tablist" aria-label="Job sections" className="no-print -mx-4 flex gap-1 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
          {TABS.filter((t) => !t.office || me?.isOffice).map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`min-h-11 shrink-0 border-b-2 px-3 text-sm font-medium ${tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 p-4 sm:p-6 md:grid-cols-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 md:col-span-3 lg:col-span-2">
          {tab === "overview" && <>
          <section className="rounded-lg border bg-card p-5">
            <div className="flex flex-wrap gap-4 text-sm">
              {job.client_sites?.address && (
                <a className="flex items-center gap-1.5 text-primary hover:underline" target="_blank" rel="noreferrer" href={`https://maps.google.com/?q=${encodeURIComponent(job.client_sites.address)}`}>
                  <MapPin className="h-4 w-4" /> {job.client_sites.address}
                </a>
              )}
              {job.clients?.phone && (
                <a className="flex items-center gap-1.5 text-primary hover:underline" href={`tel:${job.clients.phone}`}>
                  <Phone className="h-4 w-4" /> {job.clients.phone}
                </a>
              )}
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm">{job.description || "No description."}</p>
            {job.customer_notes && <div className="mt-3 rounded-md bg-muted p-3 text-sm"><div className="text-xs font-semibold text-muted-foreground">Customer note (shows on quote/invoice)</div><p className="whitespace-pre-wrap">{job.customer_notes}</p></div>}
            <div className="mt-3"><CustomFields entity="job" id={id} values={job.custom_values as Record<string, unknown>} /></div>
          </section>

          <ServicesPricingCard job={job} taxRate={Number(settings?.tax_rate ?? 10)} seePricing={!!me?.isOffice || !!perms?.see_pricing} onChange={refresh} />
          <section className="rounded-lg border bg-card p-4 sm:p-5">
            <div className="flex items-center justify-between"><h3 className="font-semibold">Notes</h3>{data.notes.length > 0 && <button type="button" className="text-sm text-primary" onClick={() => setTab("work")}>See all {data.notes.length}</button>}</div>
            <div className="mt-3"><QuickNote jobId={id} authorId={me!.id} onSaved={refresh} /></div>
            {data.notes[0] && <div className="mt-3 rounded-md bg-muted p-3 text-sm"><div className="flex items-center gap-2 text-xs text-muted-foreground"><NoteBadge visibility={data.notes[0].visibility} />{data.notes[0].profiles?.full_name} · {format(new Date(data.notes[0].created_at), "d MMM h:mm a")}</div><div className="mt-1 whitespace-pre-wrap">{data.notes[0].body}</div></div>}
          </section>

          <JobMeta job={job} isOffice={!!me?.isOffice} onChange={refresh} />
          <section className="rounded-lg border bg-card p-5">
            <h3 className="font-semibold">Client sign-off</h3>
            {data.sigUrl ? (
              <div className="mt-3">
                <img src={data.sigUrl} alt="Signature" className="h-32 rounded-md border bg-card" />
                <p className="mt-1 text-sm text-muted-foreground">Signed by {job.signed_by ?? "client"}</p>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <Input placeholder="Name of person signing" value={signer} onChange={(e) => setSigner(e.target.value)} />
                <SignaturePad onSave={saveSig} />
              </div>
            )}
          </section>
          </>}
          {tab === "work" && <>
          <section className="rounded-lg border bg-card p-5">
            <h3 className="font-semibold">Notes</h3>
            <div className="mt-3"><QuickNote jobId={id} authorId={me!.id} onSaved={refresh} /></div>
            <ul className="mt-4 space-y-3">
              {data.notes.map((n) => (
                <li key={n.id} className="rounded-md bg-muted p-3 text-sm">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground"><NoteBadge visibility={n.visibility} />{n.profiles?.full_name} · {format(new Date(n.created_at), "d MMM h:mm a")}</div>
                  <div className="mt-1 whitespace-pre-wrap">{n.body}</div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Photos</h3>
              <div className="flex flex-wrap gap-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground">
                <Camera className="h-4 w-4" /> Take {photoTag.toLowerCase()} photo
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-medium">
                {uploading ? `Uploading ${uploading}…` : "Add several"}
                <input type="file" accept="image/*" multiple className="hidden" onChange={async (e) => {
                  const files = Array.from(e.target.files ?? []); e.target.value = "";
                  for (let i = 0; i < files.length; i++) { setUploading(`${i + 1} of ${files.length}`); await upload(files[i]!); }
                  setUploading(null); if (files.length > 1) toast.success(`${files.length} photos added`);
                }} />
              </label>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1" role="radiogroup" aria-label="Tag for next photo">
              {PHOTO_TAGS.map((t) => <button key={t} type="button" onClick={() => setPhotoTag(t)} className={`rounded-full border px-3 py-1 text-xs ${photoTag === t ? "border-primary bg-primary text-primary-foreground" : ""}`}>{t}</button>)}
            </div>
            {data.photos.length > 0 && <div className="mt-2 flex flex-wrap gap-1 text-xs"><span className="text-muted-foreground">Show:</span>
              {(["All", ...PHOTO_TAGS] as const).map((t) => <button key={t} type="button" onClick={() => setPhotoFilter(t)} className={`underline-offset-2 ${photoFilter === t ? "font-semibold underline" : "text-muted-foreground"}`}>{t} ({t === "All" ? data.photos.length : data.photos.filter((p) => normaliseTag(p.tag) === t).length})</button>)}</div>}
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {data.photos.filter((p) => photoFilter === "All" || normaliseTag(p.tag) === photoFilter).map((p) => (
                <div key={p.id} className="space-y-1">
                  <a href={p.url} target="_blank" rel="noreferrer">
                    <img src={p.url} alt="Job photo" className="aspect-square w-full rounded-md object-cover" />
                  </a>
                  <div className="flex items-center gap-1">
                    <select aria-label="Photo tag" className="h-7 flex-1 rounded border bg-background px-1 text-xs" value={normaliseTag(p.tag)} onChange={async (e) => { await jobScreenRepo.tagPhoto(p.id, e.target.value); refresh(); }}>
                      {PHOTO_TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <button className="text-xs text-primary" onClick={() => setMarkup(p.url)}>Draw</button>
                  </div>
                </div>
              ))}
              {data.photos.length === 0 && <p className="col-span-full text-sm text-muted-foreground">No photos yet.</p>}
            </div>
          </section>

          {markup && <PhotoMarkup jobId={id} url={markup} onSaved={refresh} onClose={() => setMarkup(null)} />}
          <Attachments jobId={id} />
          <VoiceMemos jobId={id} />
          <JobForms jobId={id} isOffice={!!me?.isOffice} />
          <JobDiagrams jobId={id} />
          <JobDiary jobId={id} title={job.title} address={job.client_sites?.address ?? null} client={job.clients?.name ?? null} />
          <PdfForms jobId={id} />
          </>}
          {tab === "time" && <>
          <section className="rounded-lg border bg-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Time on site</h3>
              <span className="text-sm text-muted-foreground">{Math.floor(totalMins / 60)}h {Math.round(totalMins % 60)}m total</span>
            </div>
            <div className="mt-3">
              {openTimer ? (
                <Button variant="destructive" onClick={stopTimer}><Square /> Check out</Button>
              ) : (
                <Button onClick={startTimer}><Play /> Check in & start</Button>
              )}
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {data.time.map((t) => (
                <li key={t.id} className="text-muted-foreground">
                  {t.profiles?.full_name} · {format(new Date(t.started_at), "d MMM h:mm a")} —{" "}
                  {t.ended_at ? `${format(new Date(t.ended_at), "h:mm a")} (${formatDistanceStrict(new Date(t.started_at), new Date(t.ended_at))})` : "on site now"}
                </li>
              ))}
            </ul>
          </section>

          <ServicesPricingCard job={job} taxRate={Number(settings?.tax_rate ?? 10)} seePricing={!!me?.isOffice || !!perms?.see_pricing} onChange={refresh} />
          </>}
          {tab === "money" && me?.isOffice && <>
          <section className="flex flex-wrap gap-2 rounded-lg border bg-card p-5">
            <h3 className="w-full font-semibold">Quotes & invoices</h3>
            <Button variant="secondary" onClick={() => job.client_id ? createDoc("quote") : toast.error("Add a client to this job first")}>Create quote</Button>
            <Button onClick={() => createDoc("invoice")}>Create invoice from time & materials</Button>
            <Button variant="outline" asChild><Link to="/jobs/$id/report" params={{ id }}>Job report</Link></Button>
          </section>
          <JobCosts jobId={id} />
          </>}
          {tab === "safety" && <>
          <SafetyCheck jobId={id} />
          <PreStartSignoff jobId={id} />
          <JobCompliance jobId={id} siteId={job.site_id} address={job.client_sites?.address ?? null} />
          </>}
        </div>

        <div className="min-w-0 space-y-6 md:col-span-2 lg:col-span-1">
          {me?.isOffice && (
            <section id="job-scheduling" className="space-y-3 rounded-lg border bg-card p-5">
              <h3 className="font-semibold">Scheduling</h3>
              <div className="space-y-1">
                <Label>Assigned to</Label>
                <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={job.assigned_to ?? ""} onChange={(e) => update({ assigned_to: e.target.value || null }, `Assigned to ${staff.find((s) => s.id === e.target.value)?.full_name ?? "nobody"}`)}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
              </div>
              <DivisionPicker className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={job.division_id ?? null} onChange={(d) => update({ division_id: d }, "Division changed")} />
              <div className="space-y-1">
                <Label htmlFor="job-start">Start</Label>
                <Input id="job-start" type="datetime-local" defaultValue={toLocal(job.scheduled_start)} onBlur={(e) => update({ scheduled_start: e.target.value ? new Date(e.target.value).toISOString() : null }, "Rescheduled")} />
              </div>
              <div className="space-y-1">
                <Label>End</Label>
                <Input type="datetime-local" defaultValue={toLocal(job.scheduled_end)} onBlur={(e) => update({ scheduled_end: e.target.value ? new Date(e.target.value).toISOString() : null })} />
              </div>
              {job.client_id && (
                <Link to="/clients/$id" params={{ id: job.client_id }} className="block text-sm text-primary hover:underline">View client →</Link>
              )}
            </section>
          )}
          <JobWarranty job={job} isOffice={!!me?.isOffice} onChange={refresh} />
          {me?.isOffice && <JobRecurring jobId={id} start={job.scheduled_start} />}
          <section className="rounded-lg border bg-card p-5">
            <h3 className="font-semibold">Activity</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {data.activity.map((a) => (
                <li key={a.id} className="border-l-2 border-primary pl-3">
                  <div>{a.message}</div>
                  <div className="text-xs text-muted-foreground">{a.profiles?.full_name} · {format(new Date(a.created_at), "d MMM h:mm a")}</div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

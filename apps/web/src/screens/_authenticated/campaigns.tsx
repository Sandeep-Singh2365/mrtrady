import { rows } from "@/lib/repos/rows";
import { businessRepo } from "@/lib/repos/business";
import { keys } from "@/lib/queryKeys";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@/compat/router";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/Modal";
import { toast } from "@/lib/toast";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage } from "@mrtrady/domain/paging";
import { Pager } from "@/components/Pager";
import { MobileRow } from "@/components/MobileTable";
import { workflows } from "@/lib/repos/workflows";
import { moveStatus } from "@/lib/repos/statusGuard";
import { nextStatuses } from "@mrtrady/domain/stateMachines";

export const Route = createFileRoute("/_authenticated/campaigns")({ head: () => ({ meta: [{ title: "Campaigns — Mr Trady" }] }), component: Campaigns });

function Campaigns() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const pg = usePagedQuery("campaigns", {}, (from, to) => businessRepo.campaignsPage(from, to));
  const rows = pg.rows;
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.campaigns] }); qc.invalidateQueries({ queryKey: [keys.messageLog] }); };
  async function run(id: string) {
    try { const n = await workflows.runCampaign(id); toast.success(`Campaign queued to ${n} clients — nothing is sent until messaging is configured`); refresh(); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function setStatus(id: string, from: string, to: string) {
    try { await moveStatus("campaign", id, from, to); refresh(); } catch (e) { toast.error((e as Error).message); }
  }
  return <>
    <PageHeader title="Marketing campaigns" subtitle="Win-back and seasonal campaigns. Recipients are selected and queued in one transaction." actions={<Button onClick={() => setOpen(true)}>New campaign</Button>} />
    <div className="p-4 sm:p-6"><div className="overflow-hidden rounded-lg border bg-card">
      <table className="hidden w-full text-sm md:table"><thead><tr className="border-b bg-muted/40 text-left"><th className="p-3">Campaign</th><th className="p-3">Audience</th><th className="p-3">Channel</th><th className="p-3">Status</th><th className="p-3">Sent</th><th className="p-3">Last run</th><th className="p-3" /></tr></thead><tbody>{rows.map((c) => <tr key={c.id} className="border-b last:border-0"><td className="p-3 font-medium">{c.name}</td><td className="p-3">{c.audience === "tag" ? `Tag: ${c.tag}` : c.months_since ? `No job in ${c.months_since} months` : "All clients"}</td><td className="p-3 uppercase">{c.channel}</td><td className="p-3 capitalize">{c.status}</td><td className="p-3">{c.sent_count}</td><td className="p-3 text-xs">{c.last_run ? new Date(c.last_run).toLocaleString("en-AU") : "Never"}</td><td className="p-3"><div className="flex justify-end gap-2">{["draft", "scheduled", "completed"].includes(c.status) && <Button size="sm" onClick={() => run(c.id)}>Run now</Button>}<select aria-label={`Status for ${c.name}`} className="h-8 rounded border bg-background px-1 text-xs" value={c.status} onChange={(e) => setStatus(c.id, c.status, e.target.value)}><option>{c.status}</option>{nextStatuses("campaign", c.status).filter((s) => s !== "sending").map((s) => <option key={s}>{s}</option>)}</select></div></td></tr>)}</tbody></table>
      <div className="divide-y md:hidden">{rows.map((c) => <MobileRow key={c.id} title={c.name} subtitle={`${c.channel.toUpperCase()} · ${c.audience === "tag" ? `Tag: ${c.tag}` : c.months_since ? `${c.months_since} month win-back` : "All clients"}`} meta={`${c.status} · ${c.sent_count} queued`} actions={["draft", "scheduled", "completed"].includes(c.status) ? <Button size="sm" onClick={() => run(c.id)}>Run now</Button> : undefined} />)}</div>
      {!rows.length && <p className="p-6 text-center text-sm text-muted-foreground">No campaigns yet.</p>}
    </div><Pager {...pg} /></div>
    <CampaignForm open={open} onClose={() => setOpen(false)} onSaved={refresh} />
  </>;
}

function CampaignForm({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(""); const [channel, setChannel] = useState("email"); const [audience, setAudience] = useState("all"); const [tag, setTag] = useState(""); const [months, setMonths] = useState("6"); const [subject, setSubject] = useState(""); const [body, setBody] = useState("");
  async function create(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await rows("campaigns").insert({ name, channel, audience, tag: tag || null, months_since: audience === "winback" ? +months : null, subject, body });
    if (error) { toast.error(error.message); return; }
    onClose(); onSaved(); setName(""); setBody(""); setSubject(""); toast.success("Draft campaign created");
  }
  return <Modal open={open} onClose={onClose} title="New campaign"><form onSubmit={create} className="space-y-3">
    <Input placeholder="Campaign name" value={name} onChange={(e) => setName(e.target.value)} required />
    <div className="grid grid-cols-2 gap-3"><select className="h-10 rounded-md border bg-background px-2" value={channel} onChange={(e) => setChannel(e.target.value)}><option value="email">Email</option><option value="sms">SMS</option></select><select className="h-10 rounded-md border bg-background px-2" value={audience} onChange={(e) => setAudience(e.target.value)}><option value="all">All clients</option><option value="winback">Win-back (no recent job)</option><option value="tag">By client tag</option></select></div>
    {audience === "winback" && <label className="block text-sm">Months since last job<Input type="number" min="1" value={months} onChange={(e) => setMonths(e.target.value)} /></label>}
    {audience === "tag" && <Input placeholder="Client tag (e.g. VIP)" value={tag} onChange={(e) => setTag(e.target.value)} required />}
    <Input placeholder="Subject (email)" value={subject} onChange={(e) => setSubject(e.target.value)} />
    <textarea className="min-h-32 w-full rounded-md border bg-background p-3 text-sm" placeholder={"Message — use {{client_name}} as the merge field"} value={body} onChange={(e) => setBody(e.target.value)} required />
    <p className="text-xs text-muted-foreground">Clients who opted out are excluded. Without email/SMS credentials, messages stay queued.</p><Button type="submit">Create draft</Button>
  </form></Modal>;
}

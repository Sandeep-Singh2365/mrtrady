import { SendButton } from "@/components/SendDocument";
import { accountRepo } from "@/lib/repos/account";
import { keys } from "@/lib/queryKeys";
import { CustomFields } from "@/components/CustomFields";
import { TagPicker } from "@/components/Tags";
import { ContactActions } from "@/components/ContactActions";
import { CopyButton } from "@/components/FieldBar";
import { BillToPicker } from "@/components/BillToPicker";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { ShareLink } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { STATUS_LABEL, type JobStatus } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NewJobDialog } from "./jobs.index";
import { ClientAssets, ClientContacts, ClientTimeline } from "@/components/ClientPhase4";
import { Attachments } from "@/components/JobPhase4";
import { useServerFn } from "@/compat/server-fn";
import { officeHubLink } from "@/lib/hub.functions";

export const Route = createFileRoute("/_authenticated/clients/$id")({
  head: () => ({ meta: [{ title: "Client — Mr Trady" }] }),
  component: ClientPage,
});

function ClientPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [newJob, setNewJob] = useState(false);
  const [site, setSite] = useState({ label: "", address: "" });
  const { data } = useQuery({
    queryKey: [keys.client, id],
    queryFn: async () => {
      return accountRepo.clientDetail(id);
    },
  });
  if (!data) return <div className="p-6 text-muted-foreground">Loading…</div>;
  const { client, jobs } = data;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: [keys.client, id] });
    qc.invalidateQueries({ queryKey: [keys.clients] });
  };

  async function save(patch: TablesUpdate<"clients">) {
    const { error } = await accountRepo.updateClient(id, patch);
    if (error) toast.error(error.message);
    else refresh();
  }
  async function addSite(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await accountRepo.addSite(id, site.label || "Site", site.address);
    if (error) { toast.error(error.message); return; }
    setSite({ label: "", address: "" });
    refresh();
  }

  const fields: ["name" | "contact_name" | "email" | "phone" | "billing_address", string][] = [
    ["name", "Name"], ["contact_name", "Contact"], ["email", "Email"], ["phone", "Phone"], ["billing_address", "Billing address"],
  ];

  return (
    <>
      <PageHeader title={client.name} subtitle={client.contact_name ?? ""} actions={<><SendButton variant="outline" label="Send portal link" target={{ kind: "portal", id: client.id, path: `/portal/${client.portal_token}`, client, businessName: null }} /><ShareLink path={`/portal/${client.portal_token}`} label="Portal link" /><HubLinkButton clientId={client.id} /><Button onClick={() => setNewJob(true)}>New job</Button></>} />
      <div className="grid gap-6 p-6 lg:grid-cols-3">
        <section className="space-y-3 rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Details</h3>
          {fields.map(([k, label]) => (
            <div key={k} className="space-y-1">
              <Label>{label}</Label>
              <div className="flex items-center gap-1">
                <Input defaultValue={(client[k] as string) ?? ""} onBlur={(e) => e.target.value !== (client[k] ?? "") && save({ [k]: e.target.value })} />
                {k === "phone" && client.phone && <ContactActions phone={client.phone} copy={client.phone} />}
                {k === "email" && client.email && <ContactActions email={client.email} copy={client.email} />}
                {k === "billing_address" && client.billing_address && <CopyButton text={client.billing_address} label="Copy address" />}
              </div>
            </div>
          ))}
          <div className="space-y-1">
            <Label>Notes</Label>
            <Textarea defaultValue={client.notes ?? ""} onBlur={(e) => save({ notes: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Office-only notes (never shown to staff or client)</Label>
            <Textarea defaultValue={client.private_notes ?? ""} onBlur={(e) => save({ private_notes: e.target.value })} />
          </div>
          <CustomFields entity="client" id={client.id} values={client.custom_values as Record<string, unknown>} />
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Prefers</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" defaultValue={client.preferred_contact ?? ""} onChange={(e) => save({ preferred_contact: e.target.value || null })}><option value="">No preference</option><option value="sms">Text</option><option value="email">Email</option><option value="phone">Phone call</option></select></div>
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" defaultChecked={client.marketing_opt_out} onChange={(e) => save({ marketing_opt_out: e.target.checked })} />No marketing</label>
          </div>
          <BillToPicker clientId={client.id} value={client.billing_client_id} onSaved={refresh} />
          <div className="space-y-1">
            <Label>Tags</Label>
            <TagPicker value={client.tags} onChange={(tags) => save({ tags })} />
          </div>
          <div className="space-y-1">
            <Label>Lead source</Label>
            <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={client.lead_source ?? ""} onChange={(e) => save({ lead_source: e.target.value || null })}>
              <option value="">Unknown</option>
              {["Google", "Referral", "Facebook", "Website", "booking page", "Repeat customer", "Signage", "Other"].map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
        </section>
        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Sites</h3>
          <ul className="mt-3 space-y-2">
            {client.client_sites.map((s) => (
              <li key={s.id} className="rounded-md bg-muted p-3 text-sm">
                <div className="font-medium">{s.label}</div>
                <div className="text-muted-foreground">{s.address}</div>
              </li>
            ))}
          </ul>
          <form onSubmit={addSite} className="mt-4 space-y-2">
            <Input placeholder="Label (e.g. Warehouse)" value={site.label} onChange={(e) => setSite({ ...site, label: e.target.value })} />
            <Input required placeholder="Address" value={site.address} onChange={(e) => setSite({ ...site, address: e.target.value })} />
            <Button size="sm" variant="outline">Add site</Button>
          </form>
        </section>
        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Job history</h3>
          <ul className="mt-3 divide-y">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link to="/jobs/$id" params={{ id: j.id }} className="flex items-center justify-between gap-2 py-2 text-sm hover:text-primary">
                  <span>#{j.job_no} {j.title}<br /><span className="text-xs text-muted-foreground">{j.scheduled_start ? format(new Date(j.scheduled_start), "d MMM yyyy") : "Unscheduled"}</span></span>
                  <StatusPill status={j.status} label={STATUS_LABEL[j.status as JobStatus]} />
                </Link>
              </li>
            ))}
            {jobs.length === 0 && <li className="py-2 text-sm text-muted-foreground">No jobs yet.</li>}
          </ul>
        </section>
      </div>
      <div className="grid gap-6 px-6 pb-6 lg:grid-cols-2">
        <ClientContacts clientId={id} />
        <ClientAssets clientId={id} />
        <Attachments clientId={id} />
        <ClientTimeline clientId={id} />
      </div>
      <NewJobDialog open={newJob} onClose={() => { setNewJob(false); refresh(); }} clientId={id} />
    </>
  );
}

function HubLinkButton({ clientId }: { clientId: string }) {
  const make = useServerFn(officeHubLink);
  return <Button variant="outline" onClick={async () => { try { const r = await make({ data: { clientId } }); await navigator.clipboard.writeText(r.link); toast.success("Client Hub sign-in link copied (works once, 7 days)"); } catch (e) { toast.error((e as Error).message); } }}>Copy Client Hub link</Button>;
}

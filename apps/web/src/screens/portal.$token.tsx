import { Fragment } from "react";
import { DocEditor } from "@/components/DocEditor";
import type { DocBusiness } from "@/lib/docLayout";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { getPortal } from "@/lib/public.functions";
import { calcTotals, money, STATUS_LABEL, type JobStatus } from "@mrtrady/domain/money";
import { invoiceBalance } from "@mrtrady/domain/accounting";
import { StatusPill } from "@/components/AppShell";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { paymentsEnabled, payInvoice } from "@/lib/payments.functions";
import { Button } from "@/components/ui/button";
import { hubRequestWork, hubUpdateDetails } from "@/lib/hub.functions";

export const Route = createFileRoute("/portal/$token")({
  head: () => ({
    meta: [
      { title: "Client portal — Mr Trady" },
      { name: "description", content: "Your quotes, invoices and bookings in one place." },
      { property: "og:title", content: "Client portal — Mr Trady" },
      { property: "og:description", content: "Your quotes, invoices and bookings in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Portal,
});

function Portal() {
  const { token } = Route.useParams();
  const { data, isLoading } = useQuery({ queryKey: [keys.portal, token], queryFn: () => getPortal({ data: { token } }) });
  const { data: canPay } = useQuery({ queryKey: [keys.payEnabled], queryFn: () => paymentsEnabled() });
  const [tip, setTip] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  async function pay(invoiceId: string) {
    setBusy(true);
    try { const r = await payInvoice({ data: { portalToken: token, invoiceId, tip: tip[invoiceId] ?? 0 } }); window.location.assign(r.url); }
    catch (e) { toast.error((e as Error).message); setBusy(false); }
  }
  if (isLoading) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;
  if (!data) return <div className="p-10 text-center">This portal link is not valid.</div>;
  const b = data.business;
  return (
    <div className="min-h-screen bg-background">
      <div className="hazard-stripe h-1.5" style={b?.brand_color ? { background: b.brand_color } : undefined} />
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div>
          {b?.logo_url && <img src={b.logo_url} alt="" className="mb-2 h-12 w-auto object-contain" />}
          <div className="text-sm text-muted-foreground">{b?.name}</div>
          <h1 className="text-3xl font-bold">Hi {data.client.name}</h1>
          <p className="text-sm text-muted-foreground">Questions? Call {b?.phone} or email {b?.email}.</p>
        </div>
        {(() => { const up = data.jobs.filter((j) => j.scheduled_start && new Date(j.scheduled_start) > new Date()); return up.length > 0 && (
          <div className="rounded-lg border-2 border-primary/40 bg-card p-4">
            <div className="text-xs font-bold uppercase text-primary">Upcoming visits</div>
            {up.map((j) => <div key={j.id} className="mt-1 text-sm"><b>{format(new Date(j.scheduled_start!), "EEE d MMM, h:mm a")}</b> — {j.title}</div>)}
          </div>); })()}
        <div className="flex flex-wrap gap-2"><RequestWork token={token} /><MyDetails token={token} current={data.client} /></div>
        {(() => { const todo = data.quotes.filter((q) => q.status === "sent"); return todo.length > 0 && (
          <div className="rounded-lg border-2 border-warning bg-card p-4">
            <div className="text-xs font-bold uppercase">Waiting for your approval</div>
            {todo.map((q) => <div key={q.id} className="mt-2 flex items-center justify-between gap-2 text-sm"><span>{b?.quote_prefix}{q.quote_no} {q.title} — {money(calcTotals(q.quote_lines, q.tax_rate).total)}</span><Link to="/q/$token" params={{ token: q.share_token }} className="rounded-md bg-primary px-3 py-1.5 text-primary-foreground">Review & approve</Link></div>)}
          </div>); })()}
        <Section title="Bookings & jobs">
          {data.jobs.map((j) => (
            <Row key={j.id} left={<><div className="font-medium">#{j.job_no} {j.title}</div><div className="text-xs text-muted-foreground">{j.scheduled_start ? format(new Date(j.scheduled_start), "EEE d MMM, h:mm a") : "Not yet scheduled"}</div><JobTimeline j={j} /></>}
              right={<div className="flex items-center gap-2"><StatusPill status={j.status} label={STATUS_LABEL[j.status as JobStatus]} />{["completed", "invoiced", "paid"].includes(j.status) && <Link to="/feedback/$token" params={{ token: j.feedback_token }} className="text-xs text-primary hover:underline">Rate us</Link>}</div>} />
          ))}
        </Section>
        <Section title="Quotes">
          {data.quotes.map((q) => (
            <Row key={q.id} left={<><div className="font-medium">{b?.quote_prefix}{q.quote_no} {q.title}</div><div className="text-xs text-muted-foreground">{money(calcTotals(q.quote_lines, q.tax_rate).total)}</div></>}
              right={<div className="flex items-center gap-2"><StatusPill status={q.status} /><Link to="/q/$token" params={{ token: q.share_token }} className="text-sm text-primary hover:underline">View</Link></div>} />
          ))}
        </Section>
        <Section title="Invoices">
          {data.invoices.map((i) => {
            const bal = invoiceBalance(i.invoice_lines, i.tax_rate, i.payments, i.credit_notes, i.discount);
            return (
              <Fragment key={i.id}>
              <Row left={<><div className="font-medium">{b?.invoice_prefix}{i.invoice_no}</div><div className="text-xs text-muted-foreground">Total {money(bal.total)} · Due {i.due_date ? format(new Date(i.due_date), "d MMM yyyy") : "—"}</div></>}
                right={<div className="text-right"><StatusPill status={i.status} /><div className="mt-1 text-sm font-semibold">{bal.balance > 0 ? `${money(bal.balance)} owing` : "Paid"}</div>
                  {canPay && bal.balance > 0 && (
                    <div className="mt-2 flex items-center justify-end gap-1">
                      <select aria-label="Add a tip" className="h-8 rounded border bg-background px-1 text-xs" value={tip[i.id] ?? 0} onChange={(e) => setTip({ ...tip, [i.id]: Number(e.target.value) })}>
                        {[0, 5, 10, 15].map((p) => <option key={p} value={Math.round(bal.balance * p) / 100}>{p ? `${p}% tip` : "No tip"}</option>)}
                      </select>
                      <Button size="sm" disabled={busy} onClick={() => pay(i.id)}>Pay now</Button>
                    </div>
                  )}
                  <Button size="sm" variant="outline" className="mt-2" onClick={() => setViewing(viewing === i.id ? null : i.id)}>{viewing === i.id ? "Hide invoice" : "View / print"}</Button></div>} />
              {viewing === i.id && b && <DocEditor kind="invoice" number={`${b.invoice_prefix ?? ""}${i.invoice_no}`} docNo={i.invoice_no} client={data.client} issueDate={i.issue_date} dueDate={i.due_date} taxRate={Number(i.tax_rate)} notes={i.notes} discount={Number(i.discount ?? 0)} paid={bal.paid + bal.credited}
                lines={[...i.invoice_lines].sort((x, y) => (x.sort ?? 0) - (y.sort ?? 0)).map((l) => ({ description: l.description, qty: Number(l.qty), unit_price: Number(l.unit_price) }))}
                business={b as DocBusiness} cardLink={canPay && typeof window !== "undefined" ? window.location.href : null} />}
            </Fragment>
            );
          })}
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode[] }) {
  return (
    <section className="rounded-lg border bg-card">
      <h2 className="border-b px-4 py-3 font-semibold">{title}</h2>
      <div className="divide-y">{children.length ? children : <p className="p-4 text-sm text-muted-foreground">Nothing here yet.</p>}</div>
    </section>
  );
}
function Row({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3 px-4 py-3"><div>{left}</div>{right}</div>;
}

function RequestWork({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const [desc, setDesc] = useState("");
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) return <Button variant="outline" onClick={() => setOpen(true)}>Request new work</Button>;
  return (
    <form className="space-y-2 rounded-lg border bg-card p-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { await hubRequestWork({ data: { portalToken: token, description: desc, ...(when ? { preferred_time: when } : {}) } }); toast.success("Request sent — we'll be in touch"); setOpen(false); setDesc(""); }
      catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
    }}>
      <b>What do you need done?</b>
      <textarea required minLength={3} rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full rounded-md border bg-background p-2 text-sm" />
      <label className="block text-sm">Preferred time (optional)<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="mt-1 block h-9 rounded-md border bg-background px-2" /></label>
      <div className="flex gap-2"><Button disabled={busy}>Send request</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}

function MyDetails({ token, current }: { token: string; current: { phone?: string; email?: string; preferred_contact?: string; marketing_opt_out?: boolean } }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ phone: current.phone ?? "", email: current.email ?? "", preferred_contact: current.preferred_contact ?? "", marketing_opt_out: !!current.marketing_opt_out, new_site: "" });
  if (!open) return <Button variant="outline" onClick={() => setOpen(true)}>Update my details</Button>;
  return (
    <form className="w-full space-y-2 rounded-lg border bg-card p-4 text-sm" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await hubUpdateDetails({ data: { portalToken: token, ...(f.phone ? { phone: f.phone } : {}), ...(f.email ? { email: f.email } : {}), preferred_contact: f.preferred_contact as "", marketing_opt_out: f.marketing_opt_out, ...(f.new_site ? { new_site: f.new_site } : {}) } });
        toast.success("Thanks — your details are updated"); setOpen(false);
      } catch (err) { toast.error((err as Error).message); }
    }}>
      <b>Your details</b> <span className="text-muted-foreground">(leave blank to keep as is)</span>
      <input placeholder="Mobile" aria-label="Mobile" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className="block h-9 w-full rounded-md border bg-background px-2" />
      <input type="email" placeholder="Email" aria-label="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="block h-9 w-full rounded-md border bg-background px-2" />
      <label className="block">Best way to reach me <select value={f.preferred_contact} onChange={(e) => setF({ ...f, preferred_contact: e.target.value })} className="ml-1 h-9 rounded-md border bg-background px-2"><option value="">No preference</option><option value="sms">Text</option><option value="email">Email</option><option value="phone">Phone call</option></select></label>
      <input placeholder="Add another property address" value={f.new_site} onChange={(e) => setF({ ...f, new_site: e.target.value })} className="block h-9 w-full rounded-md border bg-background px-2" />
      <label className="flex items-center gap-2"><input type="checkbox" checked={f.marketing_opt_out} onChange={(e) => setF({ ...f, marketing_opt_out: e.target.checked })} />Don't send me offers or reminders</label>
      <div className="flex gap-2"><Button>Save</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}

/** Job progress the client can follow: booked → scheduled → on the way → done. */
function JobTimeline({ j }: { j: { status: string; created_at: string; scheduled_start: string | null; on_my_way_at: string | null; completed_at: string | null; track_token: string | null } }) {
  const steps = [
    { label: "Booked", at: j.created_at },
    { label: "Scheduled", at: j.scheduled_start },
    { label: "On the way", at: j.on_my_way_at },
    { label: "Completed", at: j.completed_at },
  ];
  const live = j.on_my_way_at && !j.completed_at && j.track_token;
  return (
    <ol className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {steps.map((s) => <li key={s.label} className={s.at ? "text-foreground" : "text-muted-foreground"}>{s.at ? "●" : "○"} {s.label}{s.at ? ` ${format(new Date(s.at), "d MMM")}` : ""}</li>)}
      {live && <li><Link to="/track/$token" params={{ token: j.track_token! }} className="font-medium text-primary hover:underline">Track live</Link></li>}
    </ol>
  );
}

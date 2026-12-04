import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { askQuoteQuestion, getPublicQuote, respondToQuote } from "@/lib/public.functions";
import { paymentsEnabled, payQuoteDeposit } from "@/lib/payments.functions";
import { calcTotals, depositAmount, money, quoteActiveLines, quoteOptions } from "@mrtrady/domain/money";
import { SignaturePad } from "@/components/SignaturePad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/q/$token")({
  head: () => ({
    meta: [
      { title: "Your quote — Mr Trady" },
      { name: "description", content: "View and accept your quote online." },
      { property: "og:title", content: "Your quote — Mr Trady" },
      { property: "og:description", content: "View and accept your quote online." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PublicQuote,
});

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(b); });

function PublicQuote() {
  const { token } = Route.useParams();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: [keys.pq, token], queryFn: () => getPublicQuote({ data: { token } }) });
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [declining, setDeclining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [option, setOption] = useState<string | null>(null);
  const [addons, setAddons] = useState<Record<string, boolean>>({});
  const { data: canPay } = useQuery({ queryKey: [keys.payEnabled], queryFn: () => paymentsEnabled() });

  if (isLoading) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;
  if (!data) return <div className="p-10 text-center">This quote link is not valid.</div>;
  const { quote: q, business: b } = data;
  const done = q.status === "accepted" || q.status === "declined";
  const all = [...q.quote_lines].sort((x, y) => x.sort - y.sort).map((l) => (l.optional && !done ? { ...l, selected: !!addons[l.id] } : l));
  const opts = quoteOptions(all);
  const chosen = done ? q.chosen_option : option ?? opts[0] ?? null;
  const lines = quoteActiveLines(all, chosen);
  const addonLines = all.filter((l) => l.optional && (!l.option_name || l.option_name === chosen));
  const t = calcTotals(lines, q.tax_rate, q.discount ?? 0);
  const deposit = depositAmount(t.total, q.deposit_pct);
  const depositDue = Math.round((deposit - Number(q.deposit_paid)) * 100) / 100;
  async function payDeposit() {
    setBusy(true);
    try { const r = await payQuoteDeposit({ data: { token } }); window.location.assign(r.url); } catch (e) { toast.error((e as Error).message); setBusy(false); }
  }

  async function respond(accept: boolean, sig?: Blob) {
    if (!name.trim()) { toast.error("Please type your name"); return; }
    setBusy(true);
    try {
      await respondToQuote({ data: { token, accept, name, reason, option: chosen ?? undefined, addons: addonLines.filter((l) => l.selected).map((l) => l.id), signature: sig ? await blobToDataUrl(sig) : undefined } });
      toast.success(accept ? "Thanks — quote accepted!" : "Thanks for letting us know");
      qc.invalidateQueries({ queryKey: [keys.pq, token] });
    } catch { toast.error("Something went wrong, please try again"); }
    setBusy(false);
  }

  return (
    <div className="min-h-screen bg-background py-4 sm:py-8">
      <div className="mx-auto max-w-3xl space-y-4 px-3 sm:px-4">
        <div className="rounded-lg border bg-card p-4 sm:p-8" style={{ borderTop: `6px solid ${b?.brand_color ?? "transparent"}` }}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row">
            <div className="min-w-0">
              {b?.logo_url && <img src={b.logo_url} alt="" className="mb-2 h-14 w-auto object-contain" />}
              <div className="font-display text-2xl font-bold">{b?.name}</div>
              {b?.letterhead && <div className="whitespace-pre-wrap text-sm text-muted-foreground">{b.letterhead}</div>}
              <div className="text-sm text-muted-foreground">{b?.phone} {b?.email}</div>
            </div>
            <div className="sm:text-right">
              <div className="font-display text-xl font-bold uppercase text-primary" style={{ color: b?.brand_color ?? undefined }}>Quote</div>
              <div className="text-sm">{b?.quote_prefix}{q.quote_no}{Number(q.revision) > 1 ? ` · version ${q.revision}` : ""}</div>
              <div className="text-sm text-muted-foreground">{format(new Date(q.issue_date), "d MMM yyyy")}</div>
            </div>
          </div>
          <h2 className="mt-6 text-lg font-semibold">{q.title}</h2>
          <div className="text-sm text-muted-foreground">For {q.clients?.name}</div>
          {opts.length > 0 && (
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {opts.map((o) => {
                const tot = calcTotals(quoteActiveLines(all.map((l) => ({ ...l, selected: false })), o), q.tax_rate).total;
                return (
                  <button key={o} disabled={done} onClick={() => setOption(o)} className={`rounded-lg border-2 p-3 text-left ${chosen === o ? "border-primary bg-primary/5" : "border-border"}`}>
                    <div className="font-semibold">{o}</div><div className="text-sm text-muted-foreground">from {money(tot)}</div>
                  </button>
                );
              })}
            </div>
          )}
          {addonLines.length > 0 && (
            <div className="mt-4 space-y-1 rounded-md bg-muted p-3 text-sm">
              <div className="font-semibold">Optional extras</div>
              {addonLines.map((l) => (
                <label key={l.id} className="flex items-center gap-2">
                  <input type="checkbox" disabled={done} checked={!!l.selected} onChange={(e) => setAddons({ ...addons, [l.id]: e.target.checked })} />
                  {l.description} (+{money(Number(l.qty) * Number(l.unit_price))})
                </label>
              ))}
            </div>
          )}
          <ul className="mt-4 divide-y border-y sm:hidden" aria-label="Quote lines">
            {lines.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0"><div className="break-words font-medium">{l.description}</div><div className="text-xs text-muted-foreground">{l.qty} × {money(Number(l.unit_price))}</div></div>
                <div className="shrink-0 font-semibold tabular-nums">{money(Number(l.qty) * Number(l.unit_price))}</div>
              </li>
            ))}
          </ul>
          <table className="mt-4 hidden w-full text-sm sm:table">
            <thead className="border-b text-left text-xs uppercase text-muted-foreground"><tr><th className="py-2">Description</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Amount</th></tr></thead>
            <tbody className="divide-y">
              {lines.map((l) => <tr key={l.id}><td className="py-2">{l.description}</td><td className="py-2 text-right">{l.qty}</td><td className="py-2 text-right">{money(Number(l.qty) * Number(l.unit_price))}</td></tr>)}
            </tbody>
          </table>
          <div className="mt-4 w-full space-y-1 text-sm sm:ml-auto sm:w-56">
            <div className="flex justify-between"><span>Subtotal</span><span>{money(t.subtotal)}</span></div>
            {t.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>−{money(t.discount)}</span></div>}
            <div className="flex justify-between"><span>Tax</span><span>{money(t.tax)}</span></div>
            <div className="flex justify-between border-t pt-1 font-display text-lg font-bold"><span>Total</span><span>{money(t.total)}</span></div>
            {deposit > 0 && <div className="flex justify-between text-primary"><span>Deposit on acceptance</span><span>{money(deposit)}</span></div>}
          </div>
          {(q.notes || b?.terms) && <p className="mt-6 whitespace-pre-wrap border-t pt-4 text-xs text-muted-foreground">{q.notes || b?.terms}</p>}
        </div>

        <QuestionBox token={token} messages={data.messages} business={b?.name ?? "us"} phone={b?.phone} email={b?.email} />
        <div className="rounded-lg border bg-card p-4 sm:p-6">
          {done ? (
            <div className="space-y-3 text-center">
              <p className="font-medium">This quote was {q.status} by {q.accepted_name ?? "you"}{q.responded_at ? ` on ${format(new Date(q.responded_at), "d MMM yyyy")}` : ""}.</p>
              {q.status === "accepted" && depositDue > 0 && (canPay ? <Button disabled={busy} onClick={payDeposit}>Pay deposit {money(depositDue)} by card</Button> : <p className="text-sm text-muted-foreground">A deposit of {money(depositDue)} is due. We'll be in touch with payment details.</p>)}
              {q.status === "accepted" && deposit > 0 && depositDue <= 0 && <p className="text-sm text-success">Deposit received — thank you.</p>}
            </div>
          ) : (
            <div className="space-y-3">
              <h3 className="font-semibold">Accept this quote</h3>
              <Input placeholder="Your full name" value={name} onChange={(e) => setName(e.target.value)} />
              {declining ? (
                <>
                  <Textarea placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <div className="flex gap-2">
                    <Button variant="destructive" disabled={busy} onClick={() => respond(false)}>Decline quote</Button>
                    <Button variant="ghost" onClick={() => setDeclining(false)}>Back</Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">Sign below and press save to accept.</p>
                  <SignaturePad onSave={(blob) => !busy && respond(true, blob)} />
                  <Button variant="link" className="px-0" onClick={() => setDeclining(true)}>I'd like to decline</Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function QuestionBox({ token, messages, business, phone, email }: { token: string; messages: { id: string; direction: string; body: string; author_name: string | null; created_at: string }[]; business: string; phone?: string | null | undefined; email?: string | null | undefined }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(messages.length > 0);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  async function ask() {
    if (!name.trim() || body.trim().length < 2) { toast.error("Add your name and a question"); return; }
    setBusy(true);
    try { await askQuoteQuestion({ data: { token, name, body } }); setBody(""); toast.success(`Sent — ${business} will reply here`); await qc.invalidateQueries({ queryKey: [keys.pq, token] }); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="rounded-lg border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Questions about this quote?</h3>
        <div className="flex flex-wrap gap-2 text-sm">
          {phone && <a className="rounded-md border px-3 py-2" href={`tel:${phone}`}>Call</a>}
          {phone && <a className="rounded-md border px-3 py-2" href={`sms:${phone}`}>Text</a>}
          {email && <a className="rounded-md border px-3 py-2" href={`mailto:${email}`}>Email</a>}
          {!open && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Ask a question</Button>}
        </div>
      </div>
      {open && (
        <div className="mt-3 space-y-3">
          {messages.length > 0 && (
            <ol className="space-y-2">
              {messages.map((m) => (
                <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.direction === "in" ? "ml-auto bg-primary/10" : "bg-muted"}`}>
                  <div className="whitespace-pre-wrap break-words">{m.body}</div>
                  <div className="mt-1 text-[11px] text-muted-foreground">{m.direction === "in" ? m.author_name ?? "You" : business} · {format(new Date(m.created_at), "d MMM h:mm a")}</div>
                </li>
              ))}
            </ol>
          )}
          <Input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
          <Textarea placeholder="Type your question…" value={body} onChange={(e) => setBody(e.target.value)} />
          <Button disabled={busy} onClick={ask}>{busy ? "Sending…" : "Send question"}</Button>
        </div>
      )}
    </div>
  );
}

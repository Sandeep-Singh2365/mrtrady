import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { getBookingPage, submitBooking } from "@/lib/public.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { bookableSlots, type Window } from "@/lib/booking";
import { depositAmount, money } from "@mrtrady/domain/money";
import { Check } from "lucide-react";

export const Route = createFileRoute("/book")({
  validateSearch: (s: Record<string, unknown>): { b?: string } => (typeof s["b"] === "string" ? { b: s["b"] } : {}),
  head: () => ({
    meta: [
      { title: "Book a job online — Mr Trady" },
      { name: "description", content: "Request a booking or quote online in under a minute." },
      { property: "og:title", content: "Book a job online — Mr Trady" },
      { property: "og:description", content: "Request a booking or quote online in under a minute." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Book,
});

function Book() {
  const { b } = Route.useSearch();
  const { data: biz } = useQuery({ queryKey: [keys.booking, b], queryFn: () => getBookingPage({ data: { b } }) });
  const [f, setF] = useState({ name: "", email: "", phone: "", address: "", description: "", preferred_time: "" });
  const [slot, setSlot] = useState<{ date: string; label: string; start: string } | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const windows = (Array.isArray(biz?.booking_windows) ? biz.booking_windows : []) as Window[];
  const slots = now && windows.length ? bookableSlots(windows, biz?.counts ?? [], biz?.booking_capacity ?? 2, now, 14) : [];
  const days = [...new Set(slots.map((s) => s.date))];
  const [day, setDay] = useState<string | null>(null);
  const activeDay = day ?? days[0] ?? null;
  const [done, setDone] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const services = biz?.services ?? [];
  const chosen = services.filter((x) => picked.includes(x.id));
  const sub = chosen.reduce((t, x) => t + Number(x.unit_price || 0), 0);
  const inc = sub * (1 + Number(biz?.tax_rate ?? 10) / 100);
  const mins = chosen.reduce((t, x) => t + Number(x.duration_minutes || 0), 0);
  const dep = depositAmount(inc, biz?.default_deposit_pct ?? 0);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.email && !f.phone) { toast.error("Please give a phone number or email"); return; }
    setBusy(true);
    try { await submitBooking({ data: { ...f, description: f.description.trim().length >= 3 ? f.description : chosen.length ? "Booked online" : f.description, ...(picked.length ? { service_ids: picked } : {}), ...(slot ? { preferred_time: slot.start, preferred_date: slot.date, preferred_window: slot.label } : {}), ...(b ? { b } : {}) } }); setDone(true); } catch (err) { toast.error((err as Error).message || "Could not send"); }
    setBusy(false);
  }

  return (
    <div className="min-h-screen bg-background py-10">
      <div className="mx-auto max-w-xl space-y-4 px-4">
        <div className="hazard-stripe h-1.5 rounded" />
        <h1 className="font-display text-3xl font-bold">{biz?.name ?? "Book a job"}</h1>
        <p className="text-muted-foreground">Tell us what you need and when suits you. We'll confirm a time with you.{biz?.phone ? ` Or call ${biz.phone}.` : ""}</p>
        {biz && !biz.booking_enabled ? (
          <div className="rounded-lg border bg-card p-6">Online booking is currently closed. Please call us.</div>
        ) : done ? (
          <div className="rounded-lg border bg-card p-6 text-center"><h2 className="text-xl font-semibold">Thanks — request received!</h2><p className="mt-2 text-muted-foreground">We'll be in touch shortly to confirm.</p></div>
        ) : (
          <form onSubmit={submit} className="space-y-3 rounded-lg border bg-card p-6">
            <div className="space-y-1"><Label>Your name</Label><Input required maxLength={120} value={f.name} onChange={set("name")} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label>Phone</Label><Input type="tel" maxLength={40} value={f.phone} onChange={set("phone")} /></div>
              <div className="space-y-1"><Label>Email</Label><Input type="email" maxLength={200} value={f.email} onChange={set("email")} /></div>
            </div>
            <div className="space-y-1"><Label>Job address</Label><Input maxLength={300} value={f.address} onChange={set("address")} /></div>
            {services.length > 0 && (
              <div className="space-y-2">
                <Label>Choose your service(s)</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {services.map((x) => { const on = picked.includes(x.id); return (
                    <button key={x.id} type="button" aria-pressed={on} onClick={() => setPicked((p) => (on ? p.filter((y) => y !== x.id) : [...p, x.id]))} className={`flex min-h-16 items-start justify-between gap-2 rounded-md border p-3 text-left text-sm ${on ? "border-primary bg-primary/10" : "hover:bg-accent"}`}>
                      <span className="min-w-0"><span className="block font-medium">{x.name}</span><span className="block text-xs text-muted-foreground">{Number(x.unit_price) > 0 ? `from ${money(x.unit_price)} + GST` : "Free"}{x.duration_minutes ? ` · ~${x.duration_minutes} min` : ""}</span></span>
                      {on && <Check className="h-4 w-4 shrink-0 text-primary" />}
                    </button>); })}
                </div>
                {chosen.length > 0 && (
                  <div className="rounded-md bg-muted p-3 text-sm">
                    <div className="flex justify-between"><span>Estimate (inc GST)</span><span className="font-semibold">{money(inc)}</span></div>
                    {mins > 0 && <div className="flex justify-between text-muted-foreground"><span>About</span><span>{mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60 ? `${mins % 60}m` : ""}` : `${mins} min`}</span></div>}
                    {dep > 0 && <div className="flex justify-between"><span>Deposit to confirm</span><span className="font-semibold">{money(dep)}</span></div>}
                    <p className="mt-1 text-xs text-muted-foreground">Final price confirmed on site.{dep > 0 ? " We'll send a secure link to pay the deposit when we confirm your booking." : ""}</p>
                  </div>
                )}
              </div>
            )}
            <div className="space-y-1"><Label>{services.length ? "Anything else we should know?" : "What do you need done?"}</Label><Textarea required={!chosen.length} minLength={chosen.length ? undefined : 3} maxLength={3000} rows={4} value={f.description} onChange={set("description")} /></div>
            {slots.length > 0 ? (
              <div className="space-y-2">
                <Label>Pick an arrival window</Label>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {days.map((d) => { const dt = new Date(`${d}T12:00:00`); return (
                    <button key={d} type="button" onClick={() => { setDay(d); setSlot(null); }} className={`shrink-0 rounded-md border px-3 py-2 text-center text-xs ${activeDay === d ? "border-primary bg-primary text-primary-foreground" : ""}`}>
                      <div className="font-semibold">{dt.toLocaleDateString("en-AU", { weekday: "short" })}</div><div>{dt.toLocaleDateString("en-AU", { day: "numeric", month: "short" })}</div>
                    </button>); })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {slots.filter((s) => s.date === activeDay).map((s) => (
                    <button key={s.label} type="button" onClick={() => setSlot(s)} className={`rounded-md border px-3 py-3 text-sm ${slot?.date === s.date && slot.label === s.label ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
                      {s.label}{s.left === 1 && <span className="block text-[11px] opacity-80">last spot</span>}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-1"><Label>Preferred date & time</Label><Input type="datetime-local" value={f.preferred_time} onChange={set("preferred_time")} /></div>
            )}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Request booking"}</Button>
          </form>
        )}
      </div>
    </div>
  );
}

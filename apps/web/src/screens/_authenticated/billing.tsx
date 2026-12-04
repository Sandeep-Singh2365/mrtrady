import { businessRepo } from "@/lib/repos/business";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { useServerFn } from "@/compat/server-fn";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/AppShell";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import { useOrg } from "@/lib/data";
import { useMe } from "@/lib/auth";
import { accessState, seatLimit, subscriptionPrice, type Plan } from "@mrtrady/domain/saas";
import { openSubscriptionCheckout } from "@/lib/paddle";
import { billingPortal } from "@/lib/billing.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({ meta: [{ title: "Plan & billing — Mr Trady" }] }),
  component: Billing,
});

function Billing() {
  const { data: o } = useOrg();
  const { data: me } = useMe();
  const portal = useServerFn(billingPortal);
  const [interval, setInterval] = useState<"month" | "year">("month");
  const [extra, setExtra] = useState(0);
  const [busy, setBusy] = useState(false);
  const [alsoCover, setAlsoCover] = useState<string[]>([]);
  const { data: myBiz } = useQuery({ queryKey: [keys.myBusinessSummary], queryFn: async () => (await businessRepo.mySummary()).data ?? [] });
  if (!o) return null;
  const otherOwned = (myBiz ?? []).filter((b) => b.role === "owner" && b.org_id !== me?.orgId);
  const sub = o.sub;
  const access = accessState(sub, { comped: o.org?.comped, suspended: o.org?.status === "suspended" });
  const current = o.plans.find((p) => p.id === sub?.plan_id) as Plan | undefined;
  const label = { comped: "Free (complimentary)", active: "Active", trial: `Free trial — ${access.daysLeft} days left`, grace: `Payment failed — ${access.daysLeft} days to fix`, read_only: "Read-only — choose a plan to keep working", suspended: "Suspended — contact support" }[access.state];
  const paid = !!sub?.provider_subscription && sub.status !== "canceled";

  async function choose(p: Plan) {
    if (!me?.isOwner || !me.orgId) { toast.error("Only the business owner can change the plan"); return; }
    if (paid) { manage(); return; }
    setBusy(true);
    try { await openSubscriptionCheckout({ planId: p.id, interval, extraSeats: extra, email: me.email, orgId: me.orgId, userId: me.id, extraOrgIds: alsoCover }); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }
  async function manage() {
    try { const r = await portal(); window.open(r.url, "_blank"); } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <>
      <PaymentTestModeBanner />
      <PageHeader title="Plan & billing" subtitle={label} />
      <div className="space-y-6 p-6">
        {paid && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
            <div className="text-sm">{sub?.cancel_at_period_end ? "Your plan is cancelled and ends at the end of this billing period." : "Change plan, update your card, cancel or download invoices."}</div>
            <Button variant="outline" onClick={manage}>Manage subscription & invoices</Button>
          </div>
        )}
        <div className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-3">
          <div><div className="text-xs uppercase text-muted-foreground">Current plan</div><div className="text-xl font-bold">{current?.name ?? "—"}</div></div>
          <div><div className="text-xs uppercase text-muted-foreground">Users</div><div className="text-xl font-bold">{o.seats} / {seatLimit(current, sub?.extra_seats ?? 0, o.org?.comped) >= 9999 ? "∞" : seatLimit(current, sub?.extra_seats ?? 0, o.org?.comped)}</div></div>
          <div><div className="text-xs uppercase text-muted-foreground">Billing</div><div className="text-xl font-bold capitalize">{sub?.billing_interval === "year" ? "Yearly" : "Monthly"}</div></div>
        </div>
        <div className="flex items-center gap-2">
          {(["month", "year"] as const).map((i) => (
            <button key={i} onClick={() => setInterval(i)} className={cn("rounded-full border px-4 py-1.5 text-sm", interval === i && "bg-primary text-primary-foreground")}>{i === "month" ? "Monthly" : "Yearly — 2 months free"}</button>
          ))}
          <label className="ml-2 flex items-center gap-2 text-sm">Extra users <Input type="number" min={0} max={100} value={extra} onChange={(e) => setExtra(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className="h-8 w-20" /></label>
          <span className="text-sm text-muted-foreground">Prices in AUD, GST inclusive</span>
        </div>
        {!paid && otherOwned.length > 0 && (
          <div className="rounded-lg border bg-card p-4 text-sm">
            <div className="font-medium">Also pay for my other businesses in this checkout</div>
            <div className="mb-2 text-muted-foreground">Each ticked business gets the same plan and is billed together.</div>
            <div className="flex flex-wrap gap-4">{otherOwned.map((b) => (
              <label key={b.org_id} className="flex items-center gap-2">
                <input type="checkbox" checked={alsoCover.includes(b.org_id)} onChange={(e) => setAlsoCover((xs) => e.target.checked ? [...xs, b.org_id] : xs.filter((x) => x !== b.org_id))} />
                {b.name}
              </label>))}</div>
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-3">
          {o.plans.map((p) => {
            const feats = (p.features as string[]) ?? [];
            return (
              <div key={p.id} className={cn("flex flex-col rounded-lg border bg-card p-5", p.id === current?.id && "ring-2 ring-primary")}>
                <h3 className="text-lg font-bold">{p.name}</h3>
                <div className="mt-2 text-3xl font-bold">${subscriptionPrice(p as Plan, interval, extra)}<span className="text-sm font-normal text-muted-foreground">/{interval === "year" ? "yr" : "mo"}</span></div>
                <div className="text-sm text-muted-foreground">{p.included_seats} user{p.included_seats > 1 ? "s" : ""} included · extra users ${p.extra_seat_price}/mo</div>
                <ul className="mt-4 flex-1 space-y-1 text-sm">{feats.map((f) => <li key={f}>✓ {f}</li>)}</ul>
                <Button className="mt-4" disabled={busy} variant={p.id === current?.id ? "outline" : "default"} onClick={() => choose(p as Plan)}>{p.id === current?.id && paid ? "Current plan" : `Choose ${p.name}`}</Button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

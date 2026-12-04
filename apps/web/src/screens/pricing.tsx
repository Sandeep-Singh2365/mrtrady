import { keys } from "@/lib/queryKeys";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { publicPlansRepo } from "@/lib/repos/plans";
import { CTA, Hero, MarketingLayout, meta } from "@/components/Marketing";
import { subscriptionPrice, type Plan } from "@mrtrady/domain/saas";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pricing")({
  head: () => meta("Pricing — Mr Trady", "Simple plans for trade businesses: Starter, Pro and Business. Monthly or yearly with 2 months free. 14-day free trial, no card needed."),
  component: Pricing,
});

const faqs = [
  ["Is there a free trial?", "Yes — 14 days on the Pro plan with every feature. No card needed."],
  ["Can I change plans later?", "Any time. Upgrades apply straight away; downgrades apply at the next bill."],
  ["What happens if I stop paying?", "You get 7 days to fix a failed payment. After that your account goes read-only — your data is never deleted."],
  ["Do I need Xero?", "No. Accounting is built in. Xero, MYOB and QuickBooks sync are optional."],
  ["Do prices include GST?", "Yes, prices are in Australian dollars and include GST."],
];

function Pricing() {
  const [interval, setInterval] = useState<"month" | "year">("month");
  const { data: plans = [] } = useQuery({ queryKey: [keys.publicPlans], queryFn: publicPlansRepo.list });
  return (
    <MarketingLayout>
      <Hero kicker="Pricing" title="Pay for your team, not for features you'll never use." sub="Every plan includes quoting, scheduling, invoicing, the phone app and in-house accounting." />
      <section className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-6 flex gap-2">
          {(["month", "year"] as const).map((i) => (
            <button key={i} onClick={() => setInterval(i)} className={cn("rounded-full border px-4 py-1.5 text-sm", interval === i && "bg-primary text-primary-foreground")}>{i === "month" ? "Monthly" : "Yearly — 2 months free"}</button>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((p) => (
            <div key={p.id} className={cn("flex flex-col rounded-xl border bg-card p-6", p.id === "pro" && "ring-2 ring-primary")}>
              {p.id === "pro" && <span className="mb-2 w-fit rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">Most popular</span>}
              <h2 className="text-xl font-bold">{p.name}</h2>
              <div className="mt-2 text-4xl font-bold">${subscriptionPrice(p as Plan, interval)}<span className="text-base font-normal text-muted-foreground">/{interval === "year" ? "yr" : "mo"}</span></div>
              <p className="text-sm text-muted-foreground">{p.included_seats} user{p.included_seats > 1 ? "s" : ""} included · extra users ${p.extra_seat_price}/mo</p>
              <ul className="mt-4 flex-1 space-y-1.5 text-sm">{((p.features as string[]) ?? []).map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <Button className="mt-6" asChild><Link to="/auth" search={{ signup: true }}>Start free trial</Link></Button>
            </div>
          ))}
        </div>
        <div className="mt-16 max-w-3xl space-y-4">
          <h2 className="text-2xl font-bold">Questions</h2>
          {faqs.map(([q, a]) => <details key={q} className="rounded-lg border bg-card p-4"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-2 text-sm text-muted-foreground">{a}</p></details>)}
        </div>
      </section>
      <CTA />
    </MarketingLayout>
  );
}

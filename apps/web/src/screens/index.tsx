import { createFileRoute, Link } from "@/compat/router";
import { CalendarDays, FileText, Smartphone, Receipt, ShieldCheck, MapPinned, Calculator, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CTA, Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/")({
  head: () => meta("Mr Trady — Job management software for Australian & NZ tradies", "Quote, schedule, dispatch, invoice and get paid from one app. Built for AU/NZ trades with GST, ABA files, safety forms and certificates. 14-day free trial."),
  component: Landing,
});

const features = [
  { icon: CalendarDays, t: "Dispatch & calendar", d: "Drag jobs onto your crew's day and see everyone on the map." },
  { icon: FileText, t: "Quotes that win", d: "Good / Better / Best options, deposits and online signing." },
  { icon: Receipt, t: "Invoices & payments", d: "Card, PayID and bank transfer. Overdue reminders go out for you." },
  { icon: Smartphone, t: "On-site app", d: "Photos, notes, timers, forms and client signatures." },
  { icon: ShieldCheck, t: "Safety & compliance", d: "Take 5, JSA/SWMS and compliance certificates before work starts." },
  { icon: Calculator, t: "Accounting built in", d: "GST, P&L, bills and expenses — Xero optional, not required." },
  { icon: MapPinned, t: "Live tracking", d: "Send an 'On my way' text with a live map for your client." },
  { icon: WifiOff, t: "Works without signal", d: "Field work saves offline and syncs when you're back in range." },
];

function Landing() {
  return (
    <MarketingLayout>
      <Hero kicker="Field service management" title="Run the whole job, from first call to final payment." sub="Mr Trady keeps your office and your crew on the same page — jobs, schedules, quotes, invoices and on-site paperwork in one app made for Aussie and Kiwi trades.">
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" asChild><Link to="/auth" search={{ signup: true }}>Start 14-day free trial</Link></Button>
          <Button size="lg" variant="outline" asChild className="border-sidebar-border bg-transparent text-sidebar-accent-foreground hover:bg-sidebar-accent"><Link to="/pricing">See pricing</Link></Button>
        </div>
        <p className="mt-3 text-sm opacity-70">From $39/month. No card needed to start.</p>
      </Hero>
      <section className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-3xl font-bold">Everything a trade business needs</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.t} className="rounded-lg border bg-card p-5">
              <f.icon className="h-6 w-6 text-primary" />
              <h3 className="mt-3 font-semibold">{f.t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.d}</p>
            </div>
          ))}
        </div>
        <div className="mt-6"><Link to="/features" className="font-semibold text-primary">See all features →</Link></div>
      </section>
      <CTA />
    </MarketingLayout>
  );
}

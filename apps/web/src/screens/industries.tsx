import { createFileRoute } from "@/compat/router";
import { CTA, Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/industries")({
  head: () => meta("Industries — Mr Trady for plumbers, electricians, HVAC and more", "Job management tuned for plumbers, electricians, air conditioning techs, cleaners, builders, landscapers and other trades in Australia and New Zealand."),
  component: Industries,
});

const list: [string, string][] = [
  ["Plumbers", "Plumbing compliance certificates, backflow testing reminders, hot water service plans and Reece / Tradelink price files."],
  ["Electricians", "Certificates of compliance, test-and-tag registers, switchboard diagrams and L&H / Rexel / Middy's pricing."],
  ["HVAC & refrigeration", "Asset registers with service due dates, maintenance contracts and recurring visits."],
  ["Builders & carpenters", "Projects with stages, variations, progress claims and retention."],
  ["Cleaners", "Recurring schedules, checklists, route planning and memberships."],
  ["Landscapers & gardeners", "Seasonal service plans, site diagrams and photo before/after."],
  ["Painters", "Area-based quotes, colour notes and staged deposits."],
  ["Pest control", "Treatment certificates, annual reminders and chemical records."],
];

function Industries() {
  return (
    <MarketingLayout>
      <Hero kicker="Industries" title="Built for the way your trade works." sub="Same app, set up for your forms, certificates and pricing." />
      <section className="mx-auto grid max-w-6xl gap-4 px-6 py-16 sm:grid-cols-2">
        {list.map(([t, d]) => <div key={t} className="rounded-lg border bg-card p-6"><h2 className="text-xl font-bold">{t}</h2><p className="mt-2 text-sm text-muted-foreground">{d}</p></div>)}
      </section>
      <CTA />
    </MarketingLayout>
  );
}

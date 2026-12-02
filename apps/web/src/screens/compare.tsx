import { createFileRoute } from "@/compat/router";
import { CTA, Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/compare")({
  head: () => meta("Compare Mr Trady vs ServiceM8, Tradify, Jobber and simPRO", "See how Mr Trady compares on pricing, accounting, safety forms, projects and multi-business support."),
  component: Compare,
});

const rows: [string, string, string, string, string][] = [
  ["Works on Android and iPhone", "Yes", "iPhone first", "Yes", "Yes"],
  ["Built-in accounting (no Xero needed)", "Yes", "No", "No", "No"],
  ["Safety forms before check-in", "Yes", "Add-on", "Basic", "Yes"],
  ["Progress claims & retention", "Yes", "No", "No", "Yes"],
  ["ABA bank files & award pay", "Yes", "No", "No", "Partial"],
  ["Multiple businesses, one login", "Yes", "No", "No", "Yes"],
  ["Offline mode", "Yes", "Yes", "Partial", "Yes"],
  ["Starts at", "$39/mo", "Per job", "Per user", "Quote"],
];

function Compare() {
  return (
    <MarketingLayout>
      <Hero kicker="Compare" title="More in the box, less to pay for." sub="A fair look at how we stack up. Competitor details change — check their sites for the latest." />
      <section className="mx-auto max-w-6xl overflow-x-auto px-6 py-16">
        <table className="w-full rounded-lg border bg-card text-sm">
          <thead className="bg-muted text-left"><tr><th className="p-3" /><th className="p-3">Mr Trady</th><th className="p-3">ServiceM8</th><th className="p-3">Tradify / Jobber</th><th className="p-3">simPRO</th></tr></thead>
          <tbody className="divide-y">{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={i === 1 ? "p-3 font-semibold text-primary" : "p-3"}>{c}</td>)}</tr>)}</tbody>
        </table>
      </section>
      <CTA />
    </MarketingLayout>
  );
}

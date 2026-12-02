import { createFileRoute } from "@/compat/router";
import { CTA, Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/about")({
  head: () => meta("About Mr Trady", "Mr Trady is job management software made for small and growing trade businesses in Australia and New Zealand."),
  component: About,
});

function About() {
  return (
    <MarketingLayout>
      <Hero kicker="About" title="Less paperwork. More jobs done." sub="We build Mr Trady for trade businesses that want to spend their evenings at home, not doing invoices." />
      <section className="mx-auto max-w-3xl space-y-4 px-6 py-16 text-lg">
        <p>Most job software is made overseas and bolted onto Australian and New Zealand rules later. Mr Trady starts with GST, ABNs, award pay, ABA files, compliance certificates and safety paperwork built in.</p>
        <p>One price covers quoting, scheduling, invoicing, accounting and the phone app — no add-ons to work out.</p>
      </section>
      <CTA />
    </MarketingLayout>
  );
}

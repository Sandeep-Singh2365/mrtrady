import { createFileRoute } from "@/compat/router";
import { CompanyIdentity, Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/privacy")({
  head: () => meta("Privacy policy — Mr Trady", "How Mr Trady collects, stores and protects your business and customer information under the Australian Privacy Principles."),
  component: Privacy,
});

function Privacy() {
  return (
    <MarketingLayout>
      <Hero kicker="Legal" title="Privacy policy" sub="Summary aligned with the Australian Privacy Principles and NZ Privacy Act 2020. Have it reviewed before launch." />
      <section className="mx-auto max-w-3xl space-y-4 px-6 py-16">
        <CompanyIdentity />
        <p><b>What we collect.</b> Your account details, your business records, and the customer details you enter to do your work.</p>
        <p><b>How it's kept apart.</b> Each business's records are separated so no other business can see them.</p>
        <p><b>Who we share with.</b> Only services you switch on (email, SMS, payments, accounting sync), and only to do the job you asked.</p>
        <p><b>Your choices.</b> Ask us to export or delete your data at any time.</p>
      </section>
    </MarketingLayout>
  );
}

import { createFileRoute } from "@/compat/router";
import { CompanyIdentity, Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/terms")({
  head: () => meta("Terms of service — Mr Trady", "The terms that apply when you use Mr Trady job management software."),
  component: Terms,
});

function Terms() {
  return (
    <MarketingLayout>
      <Hero kicker="Legal" title="Terms of service" sub="Plain-English summary. Have your lawyer review the full version before launch." />
      <section className="mx-auto max-w-3xl space-y-4 px-6 py-16">
        <CompanyIdentity />
        <p><b>Your account.</b> You're responsible for the people you invite and what they do in your business account.</p>
        <p><b>Billing.</b> Plans renew monthly or yearly until cancelled. A failed payment gives you 7 days to fix it before the account becomes read-only.</p>
        <p><b>Your data.</b> You own your data. You can export it at any time. We don't sell it.</p>
        <p><b>Cancelling.</b> Cancel any time from Plan &amp; billing. Access continues to the end of the paid period.</p>
        <p><b>Fair use.</b> No spam, illegal content or attempts to access other businesses' data.</p>
      </section>
    </MarketingLayout>
  );
}

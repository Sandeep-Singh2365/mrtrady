import { createFileRoute } from "@/compat/router";
import { Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/contact")({
  head: () => meta("Contact Mr Trady", "Questions about Mr Trady, demos or switching from another app? Get in touch with our team."),
  component: Contact,
});

function Contact() {
  return (
    <MarketingLayout>
      <Hero kicker="Contact" title="Talk to a real person." sub="Questions, a demo, or help moving your data across from another app." />
      <section className="mx-auto max-w-3xl space-y-3 px-6 py-16">
        <p>Email: <a className="font-semibold text-primary" href="mailto:hello@mrtrady.com.au">hello@mrtrady.com.au</a></p>
        <p className="text-muted-foreground">Already a customer? Use Help inside the app for the fastest reply.</p>
      </section>
    </MarketingLayout>
  );
}

import { createFileRoute } from "@/compat/router";
import { CTA, Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/blog")({
  head: () => meta("Guides for trade businesses — Mr Trady", "Practical guides on quoting, getting paid faster, GST, safety paperwork and growing a trade business in Australia and NZ."),
  component: Blog,
});

const posts: [string, string][] = [
  ["How to get paid in 7 days instead of 30", "Send the invoice from the job, add a card payment link, and let automatic reminders do the chasing."],
  ["Good, Better, Best: quoting that lifts your average job", "Giving clients three options makes the decision about which, not whether."],
  ["Take 5 and SWMS: what you actually need on site", "A plain-English guide to pre-start safety paperwork for small crews."],
  ["Taxable payments annual report (TPAR) for contractors", "Which payments to report each August, and how to export them."],
  ["Moving off spreadsheets: a 1-week plan", "Import clients, set your price list, and run your first week of jobs in the app."],
];

function Blog() {
  return (
    <MarketingLayout>
      <Hero kicker="Guides" title="Run a better trade business." sub="Short, practical reads from people who've done the paperwork." />
      <section className="mx-auto grid max-w-6xl gap-4 px-6 py-16 md:grid-cols-2">
        {posts.map(([t, d]) => <article key={t} className="rounded-lg border bg-card p-6"><h2 className="text-xl font-bold">{t}</h2><p className="mt-2 text-sm text-muted-foreground">{d}</p></article>)}
      </section>
      <CTA />
    </MarketingLayout>
  );
}

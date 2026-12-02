import { createFileRoute } from "@/compat/router";
import { CTA, Hero, MarketingLayout, meta } from "@/components/Marketing";

export const Route = createFileRoute("/features")({
  head: () => meta("Features — Mr Trady job management", "Scheduling, dispatch, quoting, invoicing, payments, safety forms, certificates, timesheets, payroll, inventory, projects and in-house accounting in one app."),
  component: Features,
});

const groups: [string, string[]][] = [
  ["Win the work", ["Online booking page", "Requests inbox", "Good / Better / Best quotes with add-ons", "Deposits and online quote signing", "Automatic quote follow-ups", "Price book with photos", "Wholesaler price file import"]],
  ["Schedule & dispatch", ["Drag-and-drop dispatch board and calendar", "Live staff map and route planner", "Job queues, badges and tags", "Recurring jobs and service plans", "'On my way' texts with live tracking"]],
  ["On the job", ["Phone app that works offline", "Photos with markup, notes, voice memos", "Take 5, JSA and SWMS safety checks", "Client sign-off and signatures", "Compliance certificates", "Asset QR / barcode scanning", "Site diagrams"]],
  ["Get paid", ["Invoices with GST and discounts", "Card payments, PayID and BPAY details", "Client portal and Client Hub", "Overdue reminders", "Memberships with automatic billing", "Progress claims with retention"]],
  ["Run the business", ["In-house accounting: P&L, GST, bills, expenses", "Optional Xero / MYOB / QuickBooks sync", "Timesheets, award pay and ABA bank files", "Purchase orders and inventory", "Projects, variations and budgets", "Reports, NPS and job profit"]],
  ["Grow with you", ["Unlimited businesses under one login", "Staff invites, roles and permissions", "Subcontractor access", "Two-step login and full activity log", "Australian and New Zealand GST"]],
];

function Features() {
  return (
    <MarketingLayout>
      <Hero kicker="Features" title="One app instead of six." sub="Everything from the first phone call to the final payment, plus the paperwork Aussie and Kiwi trades actually need." />
      <section className="mx-auto grid max-w-6xl gap-6 px-6 py-16 md:grid-cols-2 lg:grid-cols-3">
        {groups.map(([t, items]) => (
          <div key={t} className="rounded-lg border bg-card p-6">
            <h2 className="text-xl font-bold">{t}</h2>
            <ul className="mt-3 space-y-1.5 text-sm">{items.map((i) => <li key={i}>✓ {i}</li>)}</ul>
          </div>
        ))}
      </section>
      <CTA />
    </MarketingLayout>
  );
}

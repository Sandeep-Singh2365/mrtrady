import { useState } from "react";
import { createFileRoute, Link } from "@/compat/router";
import { Lock, Search } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { NAV_GROUPS, NAV_HINTS, NAV_ITEMS, PRIMARY_NAV } from "@/lib/nav";
import { iconFor } from "@/components/navIcons";
import { useFeatures } from "@/lib/features";
import { useMe } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/manage")({
  head: () => ({ meta: [
    { title: "Settings & tools — Mr Trady" },
    { name: "description", content: "Every Mr Trady tool and setting in one place: price list, stock, forms, team, accounting, integrations and business details." },
    { property: "og:title", content: "Settings & tools — Mr Trady" },
    { property: "og:description", content: "Every Mr Trady tool and setting in one place." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ManageHub,
});

const STAFF_PAGES = ["/my-day", "/routes", "/timesheets", "/catalog", "/scan", "/security", "/preferences", "/help"];

/** Settings hub: everything that isn't in the short main menu, grouped and searchable. */
function ManageHub() {
  const { data: me } = useMe();
  const { lockedPath } = useFeatures();
  const [q, setQ] = useState("");
  const primary = new Set(PRIMARY_NAV.map((p) => p.to));
  const term = q.trim().toLowerCase();
  const items = NAV_ITEMS.filter((n) => (me?.isOffice ? !primary.has(n.to) : STAFF_PAGES.includes(n.to)))
    .filter((n) => !term || n.label.toLowerCase().includes(term) || (NAV_HINTS[n.to] ?? "").toLowerCase().includes(term));
  return (
    <>
      <PageHeader title="Settings & tools" subtitle="Everything else in Mr Trady, grouped. Business details, bank details and invoice look are under Business." />
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <label className="relative block">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <input aria-label="Search settings and tools" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search e.g. price list, stock, bank, forms…" className="h-11 w-full rounded-md border bg-background pl-9 pr-3 text-base sm:text-sm" />
        </label>
        {NAV_GROUPS.map((g) => {
          const list = items.filter((n) => n.group === g);
          if (!list.length) return null;
          return (
            <section key={g}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g === "Business" ? "Business & account" : g}</h2>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((n) => { const Icon = iconFor(n.to); return (
                  <li key={n.to}>
                    <Link to={n.to} className="flex h-full items-start gap-3 rounded-lg border bg-card p-3 transition-colors hover:border-primary hover:bg-accent">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1 font-medium">{n.to === "/settings" ? "Business details" : n.label}{lockedPath(n.to) && <Lock aria-label="Not on your plan" className="h-3 w-3 text-muted-foreground" />}</span>
                        {NAV_HINTS[n.to] && <span className="block text-xs text-muted-foreground">{NAV_HINTS[n.to]}</span>}
                      </span>
                    </Link>
                  </li>); })}
              </ul>
            </section>
          );
        })}
        {!items.length && <p className="py-10 text-center text-muted-foreground">Nothing matches “{q}”.</p>}
      </div>
    </>
  );
}

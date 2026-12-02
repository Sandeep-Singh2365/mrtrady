import { keys } from "@/lib/queryKeys";
import { useQuery as useQueryCompany } from "@tanstack/react-query";
import { platformPublicRepo } from "@/lib/repos/session";
import { Link } from "@/compat/router";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Menu } from "lucide-react";

const links = [
  { to: "/features", label: "Features" },
  { to: "/pricing", label: "Pricing" },
  { to: "/industries", label: "Industries" },
  { to: "/compare", label: "Compare" },
  { to: "/blog", label: "Guides" },
] as const;

export function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="hazard-stripe h-1.5" />
      <header className="border-b bg-sidebar text-sidebar-foreground">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-md bg-sidebar-primary font-display text-lg font-bold text-sidebar-primary-foreground">MT</span>
            <span className="font-display text-xl font-bold text-sidebar-accent-foreground max-[380px]:hidden">Mr Trady</span>
          </Link>
          <nav className="ml-6 hidden gap-4 text-sm md:flex">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className="whitespace-nowrap opacity-80 hover:text-sidebar-primary hover:opacity-100" activeProps={{ className: "text-sidebar-primary opacity-100" }}>{l.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Button variant="ghost" asChild className="hidden text-sidebar-accent-foreground hover:bg-sidebar-accent sm:inline-flex"><Link to="/auth">Sign in</Link></Button>
            <Button asChild size="sm" className="sm:h-9 sm:px-4"><Link to="/auth" search={{ signup: true }}>Free trial</Link></Button>
            <details className="group relative md:hidden">
              <summary aria-label="Open menu" className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-md hover:bg-sidebar-accent"><Menu className="h-5 w-5" /></summary>
              <nav className="absolute right-0 z-50 mt-2 w-52 rounded-lg border bg-popover p-2 text-popover-foreground shadow-lg">
                {links.map((l) => <Link key={l.to} to={l.to} onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")} className="block rounded-md px-3 py-2.5 text-sm hover:bg-muted" activeProps={{ className: "font-semibold text-primary" }}>{l.label}</Link>)}
                <Link to="/auth" onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")} className="block rounded-md border-t px-3 py-2.5 text-sm hover:bg-muted">Sign in</Link>
              </nav>
            </details>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer className="border-t bg-sidebar text-sidebar-foreground">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 py-10 text-sm sm:grid-cols-4">
          <div>
            <div className="font-display text-lg font-bold text-sidebar-accent-foreground">Mr Trady</div>
            <p className="mt-2 opacity-70">Job management built for Aussie and Kiwi tradies.</p>
          </div>
          <div className="space-y-1"><b className="text-sidebar-accent-foreground">Product</b>{links.map((l) => <Link key={l.to} to={l.to} className="block opacity-70 hover:opacity-100">{l.label}</Link>)}</div>
          <div className="space-y-1"><b className="text-sidebar-accent-foreground">Company</b><Link to="/about" className="block opacity-70 hover:opacity-100">About</Link><Link to="/contact" className="block opacity-70 hover:opacity-100">Contact</Link></div>
          <div className="space-y-1"><b className="text-sidebar-accent-foreground">Legal</b><Link to="/terms" className="block opacity-70 hover:opacity-100">Terms</Link><Link to="/privacy" className="block opacity-70 hover:opacity-100">Privacy</Link></div>
        </div>
      </footer>
    </div>
  );
}

export function Hero({ kicker, title, sub, children }: { kicker: string; title: string; sub: string; children?: ReactNode }) {
  return (
    <section className="bg-sidebar text-sidebar-foreground">
      <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <p className="font-display text-sm uppercase tracking-widest text-sidebar-primary">{kicker}</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-bold leading-tight text-sidebar-accent-foreground md:text-6xl">{title}</h1>
        <p className="mt-5 max-w-2xl text-lg opacity-80">{sub}</p>
        {children}
      </div>
    </section>
  );
}

export function CTA() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-16">
      <div className="flex flex-col items-start gap-4 rounded-xl border bg-card p-8 md:flex-row md:items-center">
        <div className="flex-1">
          <h2 className="text-2xl font-bold">Try Mr Trady free for 14 days</h2>
          <p className="text-muted-foreground">No card needed. Bring your team, import your clients, send your first quote today.</p>
        </div>
        <Button size="lg" asChild><Link to="/auth" search={{ signup: true }}>Start free trial</Link></Button>
      </div>
    </section>
  );
}

export function meta(title: string, description: string) {
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}

/** "Who we are" block filled from the company details the platform owner saves in Platform admin. */
export function CompanyIdentity() {
  const { data } = useCompanyDetails();
  const d = data;
  return (
    <p>
      <b>Who we are.</b>{" "}
      {d?.legal_name ? `${d.legal_name}${d.trading_name ? ` trading as ${d.trading_name}` : ""}` : "Mr Trady"}
      {d?.abn ? `, ABN ${d.abn}` : ""}{d?.acn ? `, ACN ${d.acn}` : ""}{d?.address ? `, ${d.address}` : ""}.
      {d?.support_email ? <> Contact us at <a className="underline" href={`mailto:${d.support_email}`}>{d.support_email}</a>.</> : null}
    </p>
  );
}
function useCompanyDetails() {
  return useQueryCompany({ queryKey: [keys.platformSettingsPublic], queryFn: async () => (await platformPublicRepo.company()).data });
}

import { businessRepo } from "@/lib/repos/business";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, Link } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { PageHeader } from "@/components/AppShell";

export const Route = createFileRoute("/_authenticated/search")({
  validateSearch: z.object({ q: z.string().optional() }),
  head: () => ({ meta: [{ title: "Search — Mr Trady" }] }),
  component: Search,
});

function Search() {
  const { q = "" } = Route.useSearch();
  const term = q.trim().replace(/[%,()]/g, " ");
  const num = Number(term.replace(/\D/g, ""));
  const { data, isLoading } = useQuery({
    queryKey: [keys.search, term],
    enabled: term.length > 1,
    queryFn: () => businessRepo.globalSearch(term),
  });
  const Sec = ({ title, children, n }: { title: string; n: number; children: React.ReactNode }) => (
    <section className="rounded-lg border bg-card p-4"><h3 className="mb-2 font-semibold">{title} ({n})</h3><ul className="space-y-1 text-sm">{children}</ul></section>
  );
  return (
    <>
      <PageHeader title={`Search: ${q}`} subtitle="Jobs, clients, quotes and invoices" />
      <div className="grid gap-4 p-6 md:grid-cols-2">
        {term.length < 2 && <p className="text-muted-foreground">Type at least 2 characters in the search box.</p>}
        {isLoading && term.length > 1 && <p className="text-muted-foreground">Searching…</p>}
        {data && (
          <>
            <Sec title="Jobs" n={data.jobs.length}>{data.jobs.map((j) => <li key={j.id}><Link className="text-primary hover:underline" to="/jobs/$id" params={{ id: j.id }}>#{j.job_no} {j.title}</Link> <span className="text-muted-foreground">{j.status}</span></li>)}</Sec>
            <Sec title="Clients" n={data.clients.length}>{data.clients.map((c) => <li key={c.id}><Link className="text-primary hover:underline" to="/clients/$id" params={{ id: c.id }}>{c.name}</Link> <span className="text-muted-foreground">{c.phone} {c.email}</span></li>)}</Sec>
            <Sec title="Quotes" n={data.quotes.length}>{data.quotes.map((x) => <li key={x.id}><Link className="text-primary hover:underline" to="/quotes/$id" params={{ id: x.id }}>#{x.quote_no} {x.title}</Link> <span className="text-muted-foreground">{x.status}</span></li>)}</Sec>
            <Sec title="Invoices" n={data.invoices.length}>{data.invoices.map((x) => <li key={x.id}><Link className="text-primary hover:underline" to="/invoices/$id" params={{ id: x.id }}>#{x.invoice_no} {x.clients?.name}</Link> <span className="text-muted-foreground">{x.status}</span></li>)}</Sec>
          </>
        )}
      </div>
    </>
  );
}

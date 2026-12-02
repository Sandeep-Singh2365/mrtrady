import { coreRepo } from "@/lib/repos/core";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, Link, useNavigate } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import { CheckCircle2, Circle } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Md, startTour, useHelpArticles, type Article } from "@/components/HelpKit";
import { useMe } from "@/lib/auth";
import { useFeatures } from "@/lib/features";

export const Route = createFileRoute("/_authenticated/help")({
  head: () => ({ meta: [{ title: "Help centre — Mr Trady" }, { name: "description", content: "Searchable guides and walkthroughs for every part of Mr Trady." }] }),
  component: Help,
});

const ROLE_TABS: [string, string][] = [["all", "Everything"], ["owner", "Owners"], ["office", "Office"], ["staff", "Field staff"], ["subcontractor", "Subcontractors"], ["customer", "Your customers"]];

function Help() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const { data: articles = [] } = useHelpArticles();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [open, setOpen] = useState<Article | null>(null);
  const { lockedPath, upgradeTo, nameOf } = useFeatures();
  const [showLocked, setShowLocked] = useState(true);
  const lockOf = (a: Article) => (a.page ? lockedPath(a.page) : null);
  const list = useMemo(() => {
    const t = q.toLowerCase().trim();
    return articles.filter((a) => (showLocked || !lockOf(a)) && (role === "all" || a.roles.includes(role)) && (!t || a.title.toLowerCase().includes(t) || a.body.toLowerCase().includes(t) || a.category.toLowerCase().includes(t)));
  }, [articles, q, role, showLocked, lockOf]);
  const cats = [...new Set(list.map((a) => a.category))];
  return (
    <>
      <PageHeader title="Help centre" subtitle="Step-by-step guides, walkthroughs that point at the right buttons, and answers to common questions." />
      <div className="space-y-6 p-6">
        {me?.isOffice && <SetupChecklist />}
        <div className="flex flex-wrap items-center gap-2">
          <Input placeholder="Search help — e.g. invoice, GST, roster, Xero…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-md" />
          {ROLE_TABS.map(([k, l]) => <Button key={k} size="sm" variant={role === k ? "default" : "outline"} onClick={() => setRole(k)}>{l}</Button>)}
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={showLocked} onChange={(e) => setShowLocked(e.target.checked)} />Show guides for features not on my plan</label>
        </div>
        {open ? (
          <div className="max-w-3xl space-y-4 rounded-lg border bg-card p-6">
            <button className="text-sm text-primary" onClick={() => setOpen(null)}>← All guides</button>
            <div className="text-xs uppercase text-muted-foreground">{open.category}</div>
            <h2 className="font-display text-2xl font-bold">{open.title}</h2>
            {lockOf(open) ? (
              <div className="rounded-md border border-dashed bg-muted/50 p-4 text-sm">
                <b>{nameOf(lockOf(open)!)}</b> isn't on your plan{upgradeTo(lockOf(open)!) ? ` — it's included on ${upgradeTo(lockOf(open)!)!.name} and above` : ""}. {me?.isOwner ? <Link to="/billing" className="font-semibold text-primary underline">Upgrade</Link> : "Ask your business owner to upgrade."}
                <p className="mt-2 text-muted-foreground">Here's what it does:</p>
                <p className="mt-1">{open.body.replace(/\*\*/g, "").split("\n")[0]}</p>
              </div>
            ) : <Md text={open.body} />}
            {!lockOf(open) && open.steps.length > 0 && <ol className="list-decimal space-y-1 pl-5 text-sm">{open.steps.map((s, i) => <li key={i}>{s.text}</li>)}</ol>}
            <div className="flex flex-wrap gap-2">
              {!lockOf(open) && open.steps.length > 0 && <Button onClick={() => startTour(open, navigate)}>Show me how</Button>}
              {open.page && <Button variant="outline" asChild><Link to={open.page}>Open the page</Link></Button>}
            </div>
            <Feedback id={open.id} />
          </div>
        ) : (
          cats.map((c) => (
            <section key={c} className="space-y-2">
              <h2 className="font-display text-lg font-bold">{c}</h2>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {list.filter((a) => a.category === c).map((a) => (
                  <button key={a.id} onClick={() => setOpen(a)} className="rounded-lg border bg-card p-4 text-left hover:border-primary">
                    <div className="font-semibold">{a.title}{lockOf(a) && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{upgradeTo(lockOf(a)!) ? `${upgradeTo(lockOf(a)!)!.name}+` : "Not on plan"}</span>}</div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{a.body.replace(/\*\*/g, "").slice(0, 140)}</p>
                    {a.steps.length > 0 && <div className="mt-2 text-xs font-semibold text-primary">Walkthrough · {a.steps.length} steps</div>}
                  </button>
                ))}
              </div>
            </section>
          ))
        )}
        {list.length === 0 && <p className="text-muted-foreground">Nothing matches "{q}". Try a simpler word.</p>}
        <div className="rounded-lg border bg-card p-4 text-sm">Keyboard: <b>Ctrl + K</b> (⌘K on Mac) jumps to any page. The <b>?</b> button at the top shows help for the page you're on.</div>
      </div>
    </>
  );
}

function Feedback({ id }: { id: string }) {
  const [done, setDone] = useState(false);
  if (done) return <p className="text-sm text-muted-foreground">Thanks for the feedback.</p>;
  const send = async (helpful: boolean) => { const { error } = await coreRepo.helpFeedback(id, helpful); if (error) toast.error(error.message); setDone(true); };
  return <div className="flex items-center gap-2 border-t pt-3 text-sm">Was this helpful? <Button size="sm" variant="outline" onClick={() => send(true)}>Yes</Button><Button size="sm" variant="outline" onClick={() => send(false)}>No</Button></div>;
}

function SetupChecklist() {
  const { data } = useQuery({
    queryKey: [keys.setupChecklist],
    queryFn: async () => {
      const [{ data: s }, clients, items, jobs, invoices, members] = await coreRepo.setupCounts();
      return [
        { t: "Add your ABN, logo and bank details", ok: !!(s?.abn && s?.payment_details), to: "/settings" },
        { t: "Add your price list", ok: items > 2, to: "/items" },
        { t: "Add or import a client", ok: clients > 0, to: "/clients" },
        { t: "Invite your team", ok: members > 1, to: "/staff" },
        { t: "Create your first job", ok: jobs > 0, to: "/jobs" },
        { t: "Send your first invoice", ok: invoices > 0, to: "/invoices" },
      ];
    },
  });
  if (!data || data.every((x) => x.ok)) return null;
  return (
    <div className="rounded-lg border bg-card p-4">
      <h2 className="font-semibold">Getting started — {data.filter((x) => x.ok).length} of {data.length} done</h2>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">{data.map((x) => <li key={x.t}><Link to={x.to} className="flex items-center gap-2 text-sm">{x.ok ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className="h-4 w-4 text-muted-foreground" />}<span className={x.ok ? "line-through opacity-60" : ""}>{x.t}</span></Link></li>)}</ul>
    </div>
  );
}

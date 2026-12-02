import { keys } from "@/lib/queryKeys";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@/compat/router";
import { HelpCircle, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { helpRepo } from "@/lib/repos/help";
import { Button } from "@/components/ui/button";

export type Step = { text: string; target?: string };
export type Article = { id: string; slug: string; title: string; roles: string[]; page: string | null; category: string; body: string; steps: Step[]; sort: number };

export const useHelpArticles = () =>
  useQuery({
    queryKey: [keys.helpArticles],
    staleTime: 10 * 60e3,
    queryFn: async () => (await helpRepo.articles()) as unknown as Article[],
  });

/** Tiny markdown: paragraphs, **bold**, "- " bullets. */
export function Md({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : p));
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.map((b, i) => (b.split("\n").every((l) => l.startsWith("- ")) ? <ul key={i} className="list-disc space-y-1 pl-5">{b.split("\n").map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul> : <p key={i}>{inline(b)}</p>))}
    </div>
  );
}

const TOUR_KEY = "mt-tour";
/** Start a walkthrough: goes to the page, then highlights each step's element. */
export function startTour(a: Article, navigate: ReturnType<typeof useNavigate>) {
  sessionStorage.setItem(TOUR_KEY, JSON.stringify({ id: a.id, i: 0 }));
  if (a.page) navigate({ to: a.page });
  window.dispatchEvent(new Event("mt-tour"));
}

export function TourOverlay() {
  const { data: articles = [] } = useHelpArticles();
  const [state, setState] = useState<{ id: string; i: number } | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  useEffect(() => {
    const read = () => { try { setState(JSON.parse(sessionStorage.getItem(TOUR_KEY) ?? "null")); } catch { setState(null); } };
    read();
    window.addEventListener("mt-tour", read);
    return () => window.removeEventListener("mt-tour", read);
  }, []);
  const a = articles.find((x) => x.id === state?.id);
  const step = a?.steps[state?.i ?? 0];
  useEffect(() => {
    if (!step?.target) { setRect(null); return; }
    let tries = 0;
    const t = setInterval(() => {
      const el = document.querySelector(step.target!);
      if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); setTimeout(() => setRect(el.getBoundingClientRect()), 300); clearInterval(t); }
      if (++tries > 20) clearInterval(t);
    }, 150);
    return () => clearInterval(t);
  }, [step?.target, pathname]);
  if (!a || !step || !state) return null;
  const go = (i: number) => {
    if (i >= a.steps.length || i < 0) { sessionStorage.removeItem(TOUR_KEY); setState(null); if (i >= a.steps.length) toast.success("Walkthrough finished"); return; }
    const n = { ...state, i };
    sessionStorage.setItem(TOUR_KEY, JSON.stringify(n));
    setState(n);
  };
  return (
    <div className="no-print pointer-events-none fixed inset-0 z-[60]">
      {rect && <div className="absolute rounded-md ring-4 ring-primary transition-all" style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8, boxShadow: "0 0 0 9999px hsl(0 0% 0% / 0.45)" }} />}
      <div className="pointer-events-auto absolute bottom-20 left-1/2 w-[min(92vw,420px)] -translate-x-1/2 rounded-lg border bg-popover p-4 text-popover-foreground shadow-xl md:bottom-6">
        <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground"><span>{a.title} · step {state.i + 1} of {a.steps.length}</span><button aria-label="Close walkthrough" onClick={() => go(-1)}><X className="h-4 w-4" /></button></div>
        <p className="text-sm">{step.text}</p>
        <div className="mt-3 flex justify-between"><Button size="sm" variant="outline" disabled={state.i === 0} onClick={() => go(state.i - 1)}>Back</Button><Button size="sm" onClick={() => go(state.i + 1)}>{state.i + 1 === a.steps.length ? "Finish" : "Next"}</Button></div>
      </div>
    </div>
  );
}

/** "?" button in the top bar: guides for the page you're on. */
export function PageHelp() {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const { data: articles = [] } = useHelpArticles();
  const base = "/" + (pathname.split("/")[1] ?? "");
  const here = articles.filter((a) => a.page && (a.page === pathname || a.page === base));
  return (
    <>
      <button aria-label="Help for this page" className="rounded-md p-2 hover:bg-muted" onClick={() => setOpen(true)}><HelpCircle className="h-5 w-5" /></button>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-foreground/30" onClick={() => setOpen(false)}>
          <aside className="h-full w-[min(92vw,420px)] space-y-4 overflow-y-auto bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Help for this page</h2><button aria-label="Close" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button></div>
            {here.length === 0 && <p className="text-sm text-muted-foreground">No guide for this page yet.</p>}
            {here.map((a) => (
              <div key={a.id} className="space-y-2 rounded-lg border p-4">
                <h3 className="font-semibold">{a.title}</h3>
                <Md text={a.body} />
                {a.steps.length > 0 && <Button size="sm" onClick={() => { setOpen(false); startTour(a, navigate); }}>Show me how ({a.steps.length} steps)</Button>}
              </div>
            ))}
            <Link to="/help" onClick={() => setOpen(false)} className="block text-sm font-semibold text-primary">Open the full Help centre →</Link>
          </aside>
        </div>
      )}
    </>
  );
}

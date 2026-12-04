import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@/lib/navigation";
import { useDraftList } from "@/lib/useDraft";
import { Briefcase, Clock, FileText, PenLine, Plus, Receipt, UserPlus, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = { office: boolean; variant: "header" | "tab" };

/** Always-visible "+ New" (header on desktop, centre tab on phones): create anything from anywhere. */
export function QuickCreate({ office, variant }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const done = () => setOpen(false);
  const item = "flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-accent";
  return (
    <div ref={ref} className={cn("relative", variant === "tab" && "flex justify-center")}>
      {variant === "header"
        ? <button aria-label="Create new" aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-9 items-center gap-1 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus className="h-4 w-4" /> New</button>
        : <button aria-label="Create new" aria-expanded={open} onClick={() => setOpen(!open)} className="-mt-5 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-card"><Plus className="h-7 w-7" /></button>}
      {open && (
        <div role="menu" className={cn("absolute z-50 w-56 rounded-lg border bg-popover p-1 text-popover-foreground shadow-xl", variant === "header" ? "right-0 top-11" : "bottom-16 left-1/2 -translate-x-1/2")}>
          {office && <>
            <Link role="menuitem" to="/jobs" search={{ new: true }} onClick={done} className={item}><Briefcase className="h-4 w-4 text-primary" /> New job</Link>
            <Link role="menuitem" to="/quotes" search={{ new: true }} onClick={done} className={item}><FileText className="h-4 w-4 text-primary" /> New quote</Link>
            <Link role="menuitem" to="/invoices" search={{ new: true }} onClick={done} className={item}><Receipt className="h-4 w-4 text-primary" /> New invoice</Link>
            <Link role="menuitem" to="/clients" search={{ new: true }} onClick={done} className={item}><UserPlus className="h-4 w-4 text-primary" /> New client</Link>
          </>}
          <UnfinishedDrafts open={open} onPick={done} />
          <Link role="menuitem" to="/timesheets" onClick={done} className={item}><Clock className="h-4 w-4 text-primary" /> Clock on / off</Link>
        </div>
      )}
    </div>
  );
}

/** "Unfinished" — drafts the person left (went back, closed, or started something else), resumable from anywhere. */
function UnfinishedDrafts({ open, onPick }: { open: boolean; onPick: () => void }) {
  const { list, discard } = useDraftList(open);
  const navigate = useNavigate();
  if (!list.length) return null;
  return (
    <div className="my-1 border-y py-1">
      <p className="px-3 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Unfinished</p>
      {list.slice(0, 5).map((d) => (
        <div key={d.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center">
          <button role="menuitem" onClick={() => { onPick(); navigate({ href: d.path }); }} className="flex min-h-11 min-w-0 items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-accent"><PenLine className="h-4 w-4 shrink-0 text-amber-600" /><span className="truncate">{d.label}</span></button>
          <button aria-label={`Discard ${d.label}`} onClick={() => discard(d.name)} className="grid h-9 w-9 place-items-center rounded-md text-muted-foreground hover:bg-accent"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}

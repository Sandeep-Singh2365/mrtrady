import { Link } from "@/lib/navigation";
import { useEffect, useState, type ReactNode, type SyntheticEvent } from "react";
import { Lock } from "lucide-react";
import { useMe } from "@/lib/auth";
import { PLAN_EVENT, READONLY_EVENT } from "@/lib/errors";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";

/** True when the active business can save changes. */
export function useWritable() {
  const { data: me } = useMe();
  return me ? me.writable : true;
}

export const openReadOnlyBox = () => window.dispatchEvent(new Event(READONLY_EVENT));

/** Only buttons that start a change are intercepted; navigation, export, print and filters stay usable. */
const WRITE_ACTION = /^\s*(\+|new\b|add\b|create|import|save|approve|send|invite|generate|record|book|duplicate|delete|archive|run\b|upload|sync|connect|log\b|start)/i;

function blocked(e: SyntheticEvent): boolean {
  const el = (e.target as HTMLElement).closest("button, a, [role=button], [role=menuitem]") as HTMLElement | null;
  if (!el || el.closest("[data-readonly-ok]")) return false;
  return WRITE_ACTION.test(el.textContent ?? "") || WRITE_ACTION.test(el.getAttribute("aria-label") ?? "");
}

/** Wraps page "New/Add" actions: in a read-only business, clicking opens the plan box instead of a form. */
export function WriteActions({ children }: { children: ReactNode }) {
  const writable = useWritable();
  if (writable) return <>{children}</>;
  return (
    <div className="contents" title="This business is read-only" onClickCapture={(e) => { if (blocked(e)) { e.preventDefault(); e.stopPropagation(); openReadOnlyBox(); } }}>
      {children}
    </div>
  );
}

/** App-level guard: blocks form saves in a read-only business and shows one clear box (also opened by translated errors). */
export function ReadOnlyGuard({ children }: { children: ReactNode }) {
  const { data: me } = useMe();
  const writable = me ? me.writable : true;
  const [box, setBox] = useState<"readonly" | "plan" | null>(null);
  useEffect(() => {
    const r = () => setBox("readonly"), p = () => setBox("plan");
    window.addEventListener(READONLY_EVENT, r); window.addEventListener(PLAN_EVENT, p);
    return () => { window.removeEventListener(READONLY_EVENT, r); window.removeEventListener(PLAN_EVENT, p); };
  }, []);
  return (
    <div
      className="contents"
      onSubmitCapture={(e) => {
        if (writable || (e.target as HTMLElement).closest("[data-readonly-ok]") || (e.target as HTMLElement).getAttribute("role") === "search") return;
        e.preventDefault(); e.stopPropagation(); setBox("readonly");
      }}
    >
      {children}
      <Modal open={box !== null} onClose={() => setBox(null)} title={box === "plan" ? "Not on your plan" : "Your trial has ended"}>
        <div className="space-y-4 text-sm">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-muted"><Lock className="h-5 w-5 text-primary" /></div>
          <p>{box === "plan"
            ? "That feature isn't included in this business's plan. Upgrade to unlock it."
            : "This business is read-only because the trial ended or a payment is overdue. You can still look at everything, but changes can't be saved until a plan is chosen."}</p>
          {me?.isOwner
            ? <Button asChild className="w-full" onClick={() => setBox(null)}><Link to="/billing">Choose a plan</Link></Button>
            : <p className="text-muted-foreground">Ask the business owner to update the plan.</p>}
        </div>
      </Modal>
    </div>
  );
}

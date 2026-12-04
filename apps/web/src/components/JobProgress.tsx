import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LIFECYCLE, stepIndex, type NextAction } from "@/lib/jobLifecycle";
import type { JobStatus } from "@mrtrady/domain/money";
import { cn } from "@/lib/utils";

/** Progress steps (Quote → Paid) with the one big "do this next" button. */
export function JobProgress({ status, action, busy, onAction }: { status: JobStatus; action: NextAction; busy?: boolean; onAction: () => void }) {
  const at = stepIndex(status);
  return (
    <section aria-label="Job progress" className="no-print rounded-lg border bg-card p-3 sm:p-4">
      {status === "cancelled" ? <p className="text-sm font-medium text-muted-foreground">This job was cancelled.</p> : (<>
        <ol className="grid gap-1 text-[10px] sm:flex sm:items-center sm:text-xs" style={{ gridTemplateColumns: `repeat(${LIFECYCLE.length}, minmax(0, 1fr))` }}>
          {LIFECYCLE.map((s, i) => (
            <li key={s.key} className="flex min-w-0 flex-col items-center gap-1 text-center sm:flex-1 sm:flex-row sm:text-left">
              <span aria-current={i === at ? "step" : undefined} className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[11px] font-bold", i < at && "border-primary bg-primary text-primary-foreground", i === at && "border-primary bg-primary/10 text-primary ring-2 ring-primary/30", i > at && "text-muted-foreground")}>
                {i < at ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className={cn("w-full break-words leading-tight sm:w-auto", i === at ? "font-semibold text-foreground" : "text-muted-foreground")}>{s.short ?? s.label}</span>
              {i < LIFECYCLE.length - 1 && <span className={cn("mx-1 hidden h-px flex-1 sm:block", i < at ? "bg-primary" : "bg-border")} />}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-center text-xs text-muted-foreground sm:hidden">Now: <span className="font-semibold text-foreground">{LIFECYCLE[at]?.label}</span></p>
      </>)}
      {action && <Button size="lg" className="mt-3 h-12 w-full text-base" disabled={busy} onClick={onAction}>{action.label}</Button>}
    </section>
  );
}

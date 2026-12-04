// The job's journey (Quote → Booked → In progress → Completed → Invoiced → Paid) and the one
// recommended next step shown as the big button on the job screen. Pure; mirrors stateMachines.ts.
import { canTransition } from "@mrtrady/domain/stateMachines";
import type { JobStatus } from "@mrtrady/domain/money";

export const LIFECYCLE: { key: JobStatus; label: string; short?: string }[] = [
  { key: "quote", label: "Quote" },
  { key: "work_order", label: "Booked" },
  { key: "in_progress", label: "In progress", short: "On site" },
  { key: "completed", label: "Completed", short: "Done" },
  { key: "invoiced", label: "Invoiced" },
  { key: "paid", label: "Paid" },
];

/** Index of the current step (cancelled jobs show no progress). */
export const stepIndex = (s: JobStatus) => LIFECYCLE.findIndex((x) => x.key === s);

export type NextAction =
  | { kind: "book"; label: string }
  | { kind: "schedule"; label: string }
  | { kind: "start"; label: string }
  | { kind: "complete"; label: string }
  | { kind: "invoice"; label: string }
  | { kind: "payment"; label: string }
  | { kind: "reopen"; label: string }
  | null;

/** The single most useful next step for this person on this job. */
export function nextAction(s: JobStatus, ctx: { scheduled: boolean; office: boolean; onSite: boolean; canInvoice: boolean }): NextAction {
  switch (s) {
    case "quote": return ctx.office && canTransition("job", s, "work_order") ? { kind: "book", label: "Book it in" } : null;
    case "work_order":
      if (!ctx.scheduled && ctx.office) return { kind: "schedule", label: "Schedule this job" };
      return { kind: "start", label: "Check in & start work" };
    case "in_progress": return ctx.onSite || !ctx.office ? { kind: "complete", label: "Complete job" } : { kind: "complete", label: "Mark complete" };
    case "completed": return ctx.canInvoice ? { kind: "invoice", label: "Create invoice" } : null;
    case "invoiced": return ctx.canInvoice ? { kind: "payment", label: "Record payment" } : null;
    case "cancelled": return ctx.office ? { kind: "reopen", label: "Reopen job" } : null;
    default: return null;
  }
}

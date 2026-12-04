// Client mirror of public.status_transition_ok(). The database remains the authority.
export type DocKind = "job" | "quote" | "invoice" | "purchase_order" | "subcontractor_bill" | "contract" | "service_plan" | "campaign";

const transitions: Record<DocKind, Record<string, string[]>> = {
  job: { quote: ["work_order", "in_progress", "completed", "cancelled"], work_order: ["quote", "in_progress", "completed", "invoiced", "paid", "cancelled"], in_progress: ["work_order", "completed", "invoiced", "paid", "cancelled"], completed: ["in_progress", "work_order", "invoiced", "paid"], invoiced: ["completed", "paid"], paid: ["invoiced", "completed"], cancelled: ["quote", "work_order"] },
  quote: { draft: ["sent", "accepted", "declined"], sent: ["draft", "accepted", "declined"], accepted: ["sent"], declined: ["draft", "sent"] },
  invoice: { draft: ["sent", "paid", "void"], sent: ["draft", "paid", "void"], paid: ["sent"], void: ["draft"] },
  purchase_order: { draft: ["sent", "received", "cancelled"], sent: ["draft", "received", "cancelled"], received: ["billed"], billed: [], cancelled: ["draft"] },
  subcontractor_bill: { submitted: ["approved", "rejected"], rejected: ["submitted"], approved: ["paid"], paid: [] },
  contract: { draft: ["sent", "cancelled"], sent: ["draft", "signed", "expired", "cancelled"], signed: ["active", "expired", "cancelled"], active: ["paused", "expired", "cancelled"], paused: ["active", "expired", "cancelled"], expired: ["active"], cancelled: ["draft"] },
  service_plan: { active: ["paused", "expired", "cancelled"], paused: ["active", "expired", "cancelled"], expired: ["active"], cancelled: [] },
  campaign: { draft: ["scheduled", "sending", "cancelled"], scheduled: ["draft", "sending", "cancelled"], sending: ["completed", "cancelled"], completed: ["sending"], cancelled: ["draft"] },
};

export function canTransition(kind: DocKind, from: string, to: string) {
  return from === to || !!transitions[kind]?.[from]?.includes(to);
}

export function nextStatuses(kind: DocKind, from: string) {
  return transitions[kind]?.[from] ?? [];
}

export function assertTransition(kind: DocKind, from: string, to: string) {
  if (!canTransition(kind, from, to)) throw new Error(`A ${from.replaceAll("_", " ")} ${kind.replaceAll("_", " ")} can't become ${to.replaceAll("_", " ")}`);
}

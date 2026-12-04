// Status changes for any record go through here so the allowed-moves table is never bypassed by a screen.
import { supabase } from "@/integrations/supabase/client";
import { canTransition, type DocKind } from "@mrtrady/domain/stateMachines";

const TABLE: Record<DocKind, "jobs" | "quotes" | "invoices" | "purchase_orders" | "subcontractor_bills" | "contracts" | "service_plans" | "campaigns"> = {
  job: "jobs", quote: "quotes", invoice: "invoices", purchase_order: "purchase_orders", subcontractor_bill: "subcontractor_bills", contract: "contracts", service_plan: "service_plans", campaign: "campaigns",
};

export class StatusError extends Error {}

/** Move a record to a new status (plus extra fields) only if the move is allowed. */
export async function moveStatus(kind: DocKind, id: string, from: string, to: string, extra: Record<string, unknown> = {}) {
  if (!canTransition(kind, from, to)) throw new StatusError(`Can't change from ${from.replace("_", " ")} to ${to.replace("_", " ")}`);
  // eq("status", from) makes the update a compare-and-set: a stale screen can't overwrite someone else's change.
  const { data, error } = await supabase.from(TABLE[kind]).update({ ...extra, status: to } as never).eq("id", id).eq("status", from as never).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new StatusError("Someone else changed this record — refresh and try again");
}

// Which table holds each kind of record with a status, and the error for a refused status change.
import type { DocKind } from "./stateMachines";

export const STATUS_TABLE: Record<DocKind, "jobs" | "quotes" | "invoices" | "purchase_orders" | "subcontractor_bills" | "contracts" | "service_plans" | "campaigns"> = {
  job: "jobs", quote: "quotes", invoice: "invoices", purchase_order: "purchase_orders", subcontractor_bill: "subcontractor_bills", contract: "contracts", service_plan: "service_plans", campaign: "campaigns",
};

export class StatusError extends Error {
  constructor(message: string) { super(message); this.name = "StatusError"; }
}

// Transaction-oriented commands. Every multi-row/multi-table write crosses exactly one database RPC.
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/workflows.ts
import { unwrap } from "@mrtrady/domain/results";
import type { Json } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";
import type { DocumentLine } from "@mrtrady/domain/workflows";

async function command<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  return unwrap(await query);
}

export const workflows = {
  acceptQuote: async (id: string) => await command(db.rpc("accept_quote", { _quote: id })),
  invoiceFromQuote: async (id: string, due?: string | number) => {
    const dueDate = typeof due === "number" ? new Date(Date.now() + due * 86400000).toISOString().slice(0, 10) : due;
    return await command(db.rpc("invoice_from_quote", { _quote: id, _due: dueDate ?? null as unknown as string }));
  },
  invoiceFromJob: async (id: string, due: string) => await command(db.rpc("invoice_job", { _job: id, _due: due })),
  invoiceJob: async (id: string, due?: string | number) => {
    const days = typeof due === "number" ? due : 30;
    const dueDate = typeof due === "number" || due === undefined ? new Date(Date.now() + days * 86400000).toISOString().slice(0, 10) : due;
    return await command(db.rpc("invoice_job", { _job: id, _due: dueDate }));
  },
  addMaterialsToInvoice: async (jobId: string) => await command(db.rpc("add_materials_to_invoice", { _job: jobId })),
  convertRequest: async (id: string, to: "quote" | "job") => await command(db.rpc("convert_request", { _req: id, _to: to })),
  recordPayment: async (id: string, amount: number, method: string, reference: string) => (await command(db.rpc("record_payment", { _invoice: id, _amount: amount, _method: method, _reference: reference }))) as unknown as { status: string },
  replaceLines: async (kind: "quote" | "invoice" | "purchase_order", docId: string, lines: DocumentLine[]) =>
    await command(db.rpc("replace_doc_lines", { _kind: kind, _doc: docId, _lines: lines as unknown as Json })),
  quoteFromJob: async (jobId: string) => await command(db.rpc("quote_from_job", { _job: jobId })),
  duplicateQuote: async (id: string) => await command(db.rpc("duplicate_quote", { _quote: id })),
  createPurchaseOrder: async (supplierId: string, jobId: string | null, expectedDate: string | null, notes: string, lines: DocumentLine[]) =>
    await command(db.rpc("create_purchase_order", { _supplier: supplierId, _job: jobId as string, _expected: expectedDate as string, _notes: notes, _lines: lines as unknown as Json })),
  receivePurchaseOrder: async (id: string) => await command(db.rpc("receive_purchase_order", { _po: id })),
  sendPurchaseOrder: async (id: string) => await command(db.rpc("send_purchase_order", { _po: id })),
  billPurchaseOrder: async (id: string) => await command(db.rpc("bill_purchase_order", { _po: id })),
  approveSubcontractorBill: async (id: string) => await command(db.rpc("approve_subcontractor_bill", { _bill: id })),
  saveProjectStage: async (projectId: string, stageId: string | null, values: Record<string, unknown>) =>
    await command(db.rpc("save_project_stage", { _project: projectId, _stage: stageId as string, _values: values as Json })),
  saveProjectTasks: async (projectId: string, changes: { id: string; start_date: string; end_date: string }[]) =>
    await command(db.rpc("save_project_tasks", { _project: projectId, _changes: changes as unknown as Json })),
  createProgressClaim: async (projectId: string) => await command(db.rpc("create_progress_claim", { _project: projectId })),
  bulkUpdate: async (table: "jobs" | "clients" | "quotes" | "invoices", ids: string[], action: "archive" | "unarchive" | "status" | "assign" | "add_tag", value: Record<string, unknown> = {}) =>
    await command(db.rpc("bulk_update", { _table: table, _ids: ids, _action: action, _value: value as Json })),
  runCampaign: async (id: string) => await command(db.rpc("run_campaign", { _campaign: id })),
  queueClientMessages: async (channel: "email" | "sms", audience: "all" | "tag" | "winback", tag: string, months: number | null, subject: string, body: string) =>
    await command(db.rpc("queue_client_messages", { _channel: channel, _audience: audience, _tag: tag, _months: months as number, _subject: subject, _body: body })),
  cloneCustomRole: async (sourceId: string | null, name: string, base: "staff" | "office") => await command(db.rpc("clone_custom_role", { _source: sourceId as string, _name: name, _base: base })),
  deleteCustomRole: async (id: string) => await command(db.rpc("delete_custom_role", { _role: id })),
  setDefaultPlan: async (id: string) => await command(db.rpc("set_default_plan", { _plan: id })),
  duplicateJob: async (id: string, followUp: boolean) => await command(db.rpc("duplicate_job", { _job: id, _follow_up: followUp })),
};

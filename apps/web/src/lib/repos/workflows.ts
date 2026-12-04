// Transaction-oriented commands. Every multi-row/multi-table write crosses exactly one database RPC.
import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";
import type { Json } from "@mrtrady/domain/database.types";

async function command<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  return unwrap(await query);
}

export type DocumentLine = {
  description: string;
  qty: number;
  unit_price?: number;
  unit_cost?: number;
  item_id?: string | null;
  option_name?: string | null;
  optional?: boolean;
  selected?: boolean;
};

export const workflows = {
  acceptQuote: (id: string) => command(supabase.rpc("accept_quote", { _quote: id })),
  invoiceFromQuote: (id: string, due?: string | number) => {
    const dueDate = typeof due === "number" ? new Date(Date.now() + due * 86400000).toISOString().slice(0, 10) : due;
    return command(supabase.rpc("invoice_from_quote", { _quote: id, _due: dueDate ?? null as unknown as string }));
  },
  invoiceFromJob: (id: string, due: string) => command(supabase.rpc("invoice_job", { _job: id, _due: due })),
  invoiceJob: (id: string, due?: string | number) => {
    const days = typeof due === "number" ? due : 30;
    const dueDate = typeof due === "number" || due === undefined ? new Date(Date.now() + days * 86400000).toISOString().slice(0, 10) : due;
    return command(supabase.rpc("invoice_job", { _job: id, _due: dueDate }));
  },
  addMaterialsToInvoice: (jobId: string) => command(supabase.rpc("add_materials_to_invoice", { _job: jobId })),
  convertRequest: (id: string, to: "quote" | "job") => command(supabase.rpc("convert_request", { _req: id, _to: to })),
  recordPayment: async (id: string, amount: number, method: string, reference: string) => (await command(supabase.rpc("record_payment", { _invoice: id, _amount: amount, _method: method, _reference: reference }))) as unknown as { status: string },
  replaceLines: (kind: "quote" | "invoice" | "purchase_order", docId: string, lines: DocumentLine[]) =>
    command(supabase.rpc("replace_doc_lines", { _kind: kind, _doc: docId, _lines: lines as unknown as Json })),
  quoteFromJob: (jobId: string) => command(supabase.rpc("quote_from_job", { _job: jobId })),
  duplicateQuote: (id: string) => command(supabase.rpc("duplicate_quote", { _quote: id })),

  createPurchaseOrder: (supplierId: string, jobId: string | null, expectedDate: string | null, notes: string, lines: DocumentLine[]) =>
    command(supabase.rpc("create_purchase_order", { _supplier: supplierId, _job: jobId as string, _expected: expectedDate as string, _notes: notes, _lines: lines as unknown as Json })),
  receivePurchaseOrder: (id: string) => command(supabase.rpc("receive_purchase_order", { _po: id })),
  sendPurchaseOrder: (id: string) => command(supabase.rpc("send_purchase_order", { _po: id })),
  billPurchaseOrder: (id: string) => command(supabase.rpc("bill_purchase_order", { _po: id })),
  approveSubcontractorBill: (id: string) => command(supabase.rpc("approve_subcontractor_bill", { _bill: id })),

  saveProjectStage: (projectId: string, stageId: string | null, values: Record<string, unknown>) =>
    command(supabase.rpc("save_project_stage", { _project: projectId, _stage: stageId as string, _values: values as Json })),
  saveProjectTasks: (projectId: string, changes: { id: string; start_date: string; end_date: string }[]) =>
    command(supabase.rpc("save_project_tasks", { _project: projectId, _changes: changes as unknown as Json })),
  createProgressClaim: (projectId: string) => command(supabase.rpc("create_progress_claim", { _project: projectId })),
  bulkUpdate: (table: "jobs" | "clients" | "quotes" | "invoices", ids: string[], action: "archive" | "unarchive" | "status" | "assign" | "add_tag", value: Record<string, unknown> = {}) =>
    command(supabase.rpc("bulk_update", { _table: table, _ids: ids, _action: action, _value: value as Json })),
  runCampaign: (id: string) => command(supabase.rpc("run_campaign", { _campaign: id })),
  queueClientMessages: (channel: "email" | "sms", audience: "all" | "tag" | "winback", tag: string, months: number | null, subject: string, body: string) =>
    command(supabase.rpc("queue_client_messages", { _channel: channel, _audience: audience, _tag: tag, _months: months as number, _subject: subject, _body: body })),
  cloneCustomRole: (sourceId: string | null, name: string, base: "staff" | "office") => command(supabase.rpc("clone_custom_role", { _source: sourceId as string, _name: name, _base: base })),
  deleteCustomRole: (id: string) => command(supabase.rpc("delete_custom_role", { _role: id })),
  setDefaultPlan: (id: string) => command(supabase.rpc("set_default_plan", { _plan: id })),
  duplicateJob: (id: string, followUp: boolean) => command(supabase.rpc("duplicate_job", { _job: id, _follow_up: followUp })),
};

/**
 * Data access for job/client detail panels (materials, attachments, forms, safety,
 * sign-offs, memos, warranty, assets, contacts). Functions return Supabase query
 * builders/promises unchanged so callers keep their existing error handling.
 */
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/fieldWork.ts
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";

type JobPatch = TablesUpdate<"jobs">;

export const jobDetailRepo = {
  myPermissions: async (userId: string) => await db.from("staff_permissions").select("*").eq("user_id", userId).maybeSingle(),
  queues: async () => await db.from("job_queues").select("*").order("sort"),
  update: async (id: string, patch: JobPatch) => await db.from("jobs").update(patch).eq("id", id),
  insert: async (row: TablesInsert<"jobs">) => await db.from("jobs").insert(row).select("id").single(),
  titleNo: async (id: string) => await db.from("jobs").select("title,job_no").eq("id", id).single(),
  byIdLite: async (id: string) => await db.from("jobs").select("id,job_no,title").eq("id", id).maybeSingle(),
  callbacksOf: async (id: string) => await db.from("jobs").select("id,job_no,title,status").eq("callback_of", id),
  todayForUser: async (userId: string, from: string, to: string) =>
    await db.from("jobs").select("id,job_no,title,client_sites(lat,lng),job_time_entries(id,user_id,ended_at)").eq("assigned_to", userId).gte("scheduled_start", from).lte("scheduled_start", to),
  endTimeEntry: async (id: string) => await db.from("job_time_entries").update({ ended_at: new Date().toISOString() }).eq("id", id),
  log: async (row: TablesInsert<"activity_log">) => await db.from("activity_log").insert(row),
  addPhoto: async (row: TablesInsert<"job_photos">) => await db.from("job_photos").insert(row),
};

export const materialsRepo = {
  list: async (jobId: string) => await db.from("job_materials").select("*").eq("job_id", jobId).order("created_at"),
  copySource: async (jobId: string) => await db.from("job_materials").select("description,qty,unit_price,cost_price,item_id").eq("job_id", jobId),
  insertMany: async (rows: TablesInsert<"job_materials">[]) => await db.from("job_materials").insert(rows),
  setQty: async (id: string, qty: number) => await db.from("job_materials").update({ qty }).eq("id", id),
  setLine: async (id: string, patch: { qty?: number; unit_price?: number; description?: string }) => await db.from("job_materials").update(patch).eq("id", id),
  remove: async (id: string) => await db.from("job_materials").delete().eq("id", id),
  markInvoiced: async (ids: string[]) => await db.from("job_materials").update({ invoiced: true }).in("id", ids),
  openInvoice: async (jobId: string) => await db.from("invoices").select("id,status").eq("job_id", jobId).in("status", ["draft", "sent"]).order("created_at", { ascending: false }).limit(1),
  addInvoiceLines: async (rows: TablesInsert<"invoice_lines">[]) => await db.from("invoice_lines").insert(rows),
};

export const attachmentsRepo = {
  list: async (by: { jobId?: string | undefined; clientId?: string | undefined }) => {
    const q = db.from("attachments").select("*").order("created_at", { ascending: false });
    return await (by.jobId ? q.eq("job_id", by.jobId) : q.eq("client_id", by.clientId!));
  },
  insert: async (row: TablesInsert<"attachments">) => await db.from("attachments").insert(row),
  remove: async (id: string) => await db.from("attachments").delete().eq("id", id),
};

export const jobFormsRepo = {
  forJob: async (jobId: string) => await db.from("job_forms").select("*, forms(name, form_fields(*))").eq("job_id", jobId).order("created_at"),
  forms: async () => await db.from("forms").select("*, form_fields(*)").order("name"),
  attach: async (jobId: string, formId: string) => await db.from("job_forms").insert({ job_id: jobId, form_id: formId }),
  complete: async (id: string) => await db.from("job_forms").update({ completed_at: new Date().toISOString() }).eq("id", id),
  templates: async () => await db.from("form_templates").select("*").order("name"),
  submissions: async (jobId: string) => await db.from("form_submissions").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
  submit: async (row: TablesInsert<"form_submissions">) => await db.from("form_submissions").insert(row),
};

export const expensesRepo = {
  forJob: async (jobId: string) => await db.from("expenses").select("*").eq("job_id", jobId).order("spent_on"),
  insert: async (row: TablesInsert<"expenses">) => await db.from("expenses").insert(row),
  remove: async (id: string) => await db.from("expenses").delete().eq("id", id),
};

export const recurringRepo = {
  forJob: async (jobId: string) => await db.from("recurring_rules").select("*").eq("job_id", jobId).maybeSingle(),
  setActive: async (id: string, active: boolean) => await db.from("recurring_rules").update({ active }).eq("id", id),
  remove: async (id: string) => await db.from("recurring_rules").delete().eq("id", id),
  insert: async (row: TablesInsert<"recurring_rules">) => await db.from("recurring_rules").insert(row),
};

export const safetyRepo = {
  currentUser: async () => await db.auth.getUser(),
  countToday: async (jobId: string, userId: string, since: string) => await db.from("safety_checks").select("id", { count: "exact", head: true }).eq("job_id", jobId).eq("user_id", userId).gte("created_at", since),
  forJob: async (jobId: string) => await db.from("safety_checks").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
  insert: async (row: TablesInsert<"safety_checks">) => await db.from("safety_checks").insert(row),
  signoffs: async (jobId: string) => await db.from("signoffs").select("*").eq("job_id", jobId).order("created_at"),
  addSignoff: async (row: TablesInsert<"signoffs">) => await db.from("signoffs").insert(row),
  memos: async (jobId: string) => await db.from("voice_memos").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
  addMemo: async (row: TablesInsert<"voice_memos">) => await db.from("voice_memos").insert(row).select().single(),
};

export const clientDetailRepo = {
  contacts: async (clientId: string) => await db.from("client_contacts").select("*").eq("client_id", clientId).order("name"),
  addContact: async (row: TablesInsert<"client_contacts">) => await db.from("client_contacts").insert(row),
  removeContact: async (id: string) => await db.from("client_contacts").delete().eq("id", id),
  assets: async (clientId: string) => await db.from("client_assets").select("*").eq("client_id", clientId).order("name"),
  addAsset: async (row: TablesInsert<"client_assets">) => await db.from("client_assets").insert(row),
  removeAsset: async (id: string) => await db.from("client_assets").delete().eq("id", id),
  timeline: async (clientId: string) => await Promise.all([
    db.from("quotes").select("quote_no,status,created_at").eq("client_id", clientId),
    db.from("invoices").select("invoice_no,status,created_at").eq("client_id", clientId),
    db.from("message_log").select("channel,subject,status,created_at").eq("client_id", clientId),
    db.from("jobs").select("job_no,title,created_at").eq("client_id", clientId),
  ]),
};

export const terminalRepo = {
  accounts: async () => await db.from("payment_accounts").select("provider,status,settings"),
};

/**
 * Data access for job/client detail panels (materials, attachments, forms, safety,
 * sign-offs, memos, warranty, assets, contacts). Functions return Supabase query
 * builders/promises unchanged so callers keep their existing error handling.
 */
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";

type JobPatch = TablesUpdate<"jobs">;

export const storageRepo = {
  upload: (path: string, body: Blob | File, opts?: { contentType?: string }) => supabase.storage.from("job-files").upload(path, body, opts),
  signed: (path: string, secs = 600) => supabase.storage.from("job-files").createSignedUrl(path, secs),
};

export const jobDetailRepo = {
  myPermissions: (userId: string) => supabase.from("staff_permissions").select("*").eq("user_id", userId).maybeSingle(),
  queues: () => supabase.from("job_queues").select("*").order("sort"),
  update: (id: string, patch: JobPatch) => supabase.from("jobs").update(patch).eq("id", id),
  insert: (row: TablesInsert<"jobs">) => supabase.from("jobs").insert(row).select("id").single(),
  titleNo: (id: string) => supabase.from("jobs").select("title,job_no").eq("id", id).single(),
  byIdLite: (id: string) => supabase.from("jobs").select("id,job_no,title").eq("id", id).maybeSingle(),
  callbacksOf: (id: string) => supabase.from("jobs").select("id,job_no,title,status").eq("callback_of", id),
  todayForUser: (userId: string, from: string, to: string) =>
    supabase.from("jobs").select("id,job_no,title,client_sites(lat,lng),job_time_entries(id,user_id,ended_at)").eq("assigned_to", userId).gte("scheduled_start", from).lte("scheduled_start", to),
  endTimeEntry: (id: string) => supabase.from("job_time_entries").update({ ended_at: new Date().toISOString() }).eq("id", id),
  log: (row: TablesInsert<"activity_log">) => supabase.from("activity_log").insert(row),
  addPhoto: (row: TablesInsert<"job_photos">) => supabase.from("job_photos").insert(row),
};

export const materialsRepo = {
  list: (jobId: string) => supabase.from("job_materials").select("*").eq("job_id", jobId).order("created_at"),
  copySource: (jobId: string) => supabase.from("job_materials").select("description,qty,unit_price,cost_price,item_id").eq("job_id", jobId),
  insertMany: (rows: TablesInsert<"job_materials">[]) => supabase.from("job_materials").insert(rows),
  setQty: (id: string, qty: number) => supabase.from("job_materials").update({ qty }).eq("id", id),
  setLine: (id: string, patch: { qty?: number; unit_price?: number; description?: string }) => supabase.from("job_materials").update(patch).eq("id", id),
  remove: (id: string) => supabase.from("job_materials").delete().eq("id", id),
  markInvoiced: (ids: string[]) => supabase.from("job_materials").update({ invoiced: true }).in("id", ids),
  openInvoice: (jobId: string) => supabase.from("invoices").select("id,status").eq("job_id", jobId).in("status", ["draft", "sent"]).order("created_at", { ascending: false }).limit(1),
  addInvoiceLines: (rows: TablesInsert<"invoice_lines">[]) => supabase.from("invoice_lines").insert(rows),
};

export const attachmentsRepo = {
  list: (by: { jobId?: string | undefined; clientId?: string | undefined }) => {
    const q = supabase.from("attachments").select("*").order("created_at", { ascending: false });
    return by.jobId ? q.eq("job_id", by.jobId) : q.eq("client_id", by.clientId!);
  },
  insert: (row: TablesInsert<"attachments">) => supabase.from("attachments").insert(row),
  remove: (id: string) => supabase.from("attachments").delete().eq("id", id),
};

export const jobFormsRepo = {
  forJob: (jobId: string) => supabase.from("job_forms").select("*, forms(name, form_fields(*))").eq("job_id", jobId).order("created_at"),
  forms: () => supabase.from("forms").select("*, form_fields(*)").order("name"),
  attach: (jobId: string, formId: string) => supabase.from("job_forms").insert({ job_id: jobId, form_id: formId }),
  complete: (id: string) => supabase.from("job_forms").update({ completed_at: new Date().toISOString() }).eq("id", id),
  templates: () => supabase.from("form_templates").select("*").order("name"),
  submissions: (jobId: string) => supabase.from("form_submissions").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
  submit: (row: TablesInsert<"form_submissions">) => supabase.from("form_submissions").insert(row),
};

export const expensesRepo = {
  forJob: (jobId: string) => supabase.from("expenses").select("*").eq("job_id", jobId).order("spent_on"),
  insert: (row: TablesInsert<"expenses">) => supabase.from("expenses").insert(row),
  remove: (id: string) => supabase.from("expenses").delete().eq("id", id),
};

export const recurringRepo = {
  forJob: (jobId: string) => supabase.from("recurring_rules").select("*").eq("job_id", jobId).maybeSingle(),
  setActive: (id: string, active: boolean) => supabase.from("recurring_rules").update({ active }).eq("id", id),
  remove: (id: string) => supabase.from("recurring_rules").delete().eq("id", id),
  insert: (row: TablesInsert<"recurring_rules">) => supabase.from("recurring_rules").insert(row),
};

export const safetyRepo = {
  currentUser: () => supabase.auth.getUser(),
  countToday: (jobId: string, userId: string, since: string) => supabase.from("safety_checks").select("id", { count: "exact", head: true }).eq("job_id", jobId).eq("user_id", userId).gte("created_at", since),
  forJob: (jobId: string) => supabase.from("safety_checks").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
  insert: (row: TablesInsert<"safety_checks">) => supabase.from("safety_checks").insert(row),
  signoffs: (jobId: string) => supabase.from("signoffs").select("*").eq("job_id", jobId).order("created_at"),
  addSignoff: (row: TablesInsert<"signoffs">) => supabase.from("signoffs").insert(row),
  memos: (jobId: string) => supabase.from("voice_memos").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
  addMemo: (row: TablesInsert<"voice_memos">) => supabase.from("voice_memos").insert(row).select().single(),
};

export const clientDetailRepo = {
  contacts: (clientId: string) => supabase.from("client_contacts").select("*").eq("client_id", clientId).order("name"),
  addContact: (row: TablesInsert<"client_contacts">) => supabase.from("client_contacts").insert(row),
  removeContact: (id: string) => supabase.from("client_contacts").delete().eq("id", id),
  assets: (clientId: string) => supabase.from("client_assets").select("*").eq("client_id", clientId).order("name"),
  addAsset: (row: TablesInsert<"client_assets">) => supabase.from("client_assets").insert(row),
  removeAsset: (id: string) => supabase.from("client_assets").delete().eq("id", id),
  timeline: (clientId: string) => Promise.all([
    supabase.from("quotes").select("quote_no,status,created_at").eq("client_id", clientId),
    supabase.from("invoices").select("invoice_no,status,created_at").eq("client_id", clientId),
    supabase.from("message_log").select("channel,subject,status,created_at").eq("client_id", clientId),
    supabase.from("jobs").select("job_no,title,created_at").eq("client_id", clientId),
  ]),
};

export const terminalRepo = {
  accounts: () => supabase.from("payment_accounts").select("provider,status,settings"),
};

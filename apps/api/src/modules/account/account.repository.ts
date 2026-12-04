// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/account.ts
// The new site is put on the map by the browser afterwards (lib/geo.geocodeSiteLater), as before.
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";
import { JOB_SELECT, unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const accountRepo = {
  async clientDetail(id: string) {
    const client = unwrap(await db.from("clients").select("*, client_sites(*)").eq("id", id).single());
    const jobs = (await db.from("jobs").select("id,job_no,title,status,scheduled_start").eq("client_id", id).order("created_at", { ascending: false })).data ?? [];
    return { client, jobs };
  },
  updateClient: async (id: string, patch: TablesUpdate<"clients">) => await db.from("clients").update(patch).eq("id", id),
  addSite: async (client_id: string, label: string, address: string) => {
    const r = await db.from("client_sites").insert({ client_id, label, address }).select("id").single();
    return r;
  },
  smsThreads: async () => await db.rpc("sms_threads", { _limit: 60 }),
  smsThread: async (clientId: string, limit: number) => await db.from("message_log").select("id,body,status,created_at").eq("channel", "sms").eq("client_id", clientId).order("created_at", { ascending: false }).order("id").limit(limit),
  queueSms: async (clientId: string, phone: string, body: string) => await db.from("message_log").insert({ channel: "sms", client_id: clientId, to_addr: phone, body, status: "queued", template_key: "chat" }),
  logCall: async (clientId: string, phone: string | null, notes: string) => await db.from("call_logs").insert({ client_id: clientId, phone, notes } as TablesInsert<"call_logs">),
  connections: async () => await db.from("integration_connections").select("id,provider,status,tenant_name,last_sync_at,last_error,auto_sync,settings"),
  allConnections: async () => await db.from("integration_connections").select("*"),
  requestConnection: async (provider: string) => await db.from("integration_connections").upsert({ provider, status: "requested" }, { onConflict: "org_id,provider" }),
  paymentAccounts: async () => await db.from("payment_accounts").select("id,provider,status,display_name,account_ref,settings"),
  syncJobs: async () => await db.from("sync_jobs").select("*").order("created_at", { ascending: false }).limit(50),
  saveProviderSettings: async (table: "integration_connections" | "payment_accounts", provider: string, settings: Record<string, string>, id?: string) =>
    await (id ? db.from(table).update({ settings }).eq("id", id) : db.from(table).insert({ provider, settings, status: table === "payment_accounts" ? "not_connected" : "disconnected" })),
  forms: async () => await db.from("forms").select("*, form_fields(*)").order("name"),
  createForm: async (name: string) => await db.from("forms").insert({ name }),
  deleteForm: async (id: string) => await db.from("forms").delete().eq("id", id),
  setFieldRules: async (id: string, rules: Record<string, unknown>) => await db.from("form_fields").update({ rules: rules as never }).eq("id", id),
  deleteFormField: async (id: string) => await db.from("form_fields").delete().eq("id", id),
  addFormField: async (form_id: string, label: string, kind: string, sort: number) => await db.from("form_fields").insert({ form_id, label, kind, sort }),
  async jobReport(id: string) {
    const job = unwrap(await db.from("jobs").select(JOB_SELECT).eq("id", id).single());
    const [notes, photos, time, forms] = await Promise.all([
      db.from("job_notes").select("body,created_at").eq("job_id", id).order("created_at"),
      db.from("job_photos").select("path").eq("job_id", id),
      db.from("job_time_entries").select("started_at,ended_at").eq("job_id", id),
      db.from("job_forms").select("answers, completed_at, forms(name, form_fields(id,label,sort))").eq("job_id", id),
    ]);
    return { job, notes, photos, time, forms };
  },
  myProfile: async (userId: string) => await db.from("profiles").select("full_name,phone,color").eq("id", userId).single(),
  myPrefs: async (userId: string) => await db.from("user_preferences").select("*").eq("user_id", userId).maybeSingle(),
  savePrefs: async (userId: string, patch: Record<string, unknown>) => await db.from("user_preferences").upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "user_id" }),
  updateProfile: async (userId: string, patch: TablesUpdate<"profiles">) => await db.from("profiles").update(patch).eq("id", userId),
  invoicesForTax: async (a: number, b: number) => await db.from("invoices").select("invoice_no,issue_date,due_date,status,tax_rate,discount,invoice_lines(description,qty,unit_price),clients(name,email)").range(a, b),
  billsForTax: async (a: number, b: number) => await db.from("bills").select("issue_date,paid_at,amount,tax,suppliers(name,abn)").range(a, b),
  expensesForTax: async (a: number, b: number) => await db.from("expenses").select("spent_on,amount,tax").range(a, b),
};

import { geocodeSiteLater } from "@/lib/geo";
/** Client detail, messaging, forms, connections, job reports, personal preferences, two-step login and tax exports. */
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";
import { JOB_SELECT, unwrap } from "@/lib/data";

export const accountRepo = {
  async clientDetail(id: string) {
    const client = unwrap(await supabase.from("clients").select("*, client_sites(*)").eq("id", id).single());
    const jobs = (await supabase.from("jobs").select("id,job_no,title,status,scheduled_start").eq("client_id", id).order("created_at", { ascending: false })).data ?? [];
    return { client, jobs };
  },
  updateClient: (id: string, patch: TablesUpdate<"clients">) => supabase.from("clients").update(patch).eq("id", id),
  addSite: async (client_id: string, label: string, address: string) => {
    const r = await supabase.from("client_sites").insert({ client_id, label, address }).select("id").single();
    if (r.data) geocodeSiteLater(r.data.id, address);
    return r;
  },
  smsThreads: () => supabase.rpc("sms_threads", { _limit: 60 }),
  smsThread: (clientId: string, limit: number) => supabase.from("message_log").select("id,body,status,created_at").eq("channel", "sms").eq("client_id", clientId).order("created_at", { ascending: false }).order("id").limit(limit),
  queueSms: (clientId: string, phone: string, body: string) => supabase.from("message_log").insert({ channel: "sms", client_id: clientId, to_addr: phone, body, status: "queued", template_key: "chat" }),
  logCall: (clientId: string, phone: string | null, notes: string) => supabase.from("call_logs").insert({ client_id: clientId, phone, notes } as TablesInsert<"call_logs">),
  connections: () => supabase.from("integration_connections").select("id,provider,status,tenant_name,last_sync_at,last_error,auto_sync,settings"),
  allConnections: () => supabase.from("integration_connections").select("*"),
  requestConnection: (provider: string) => supabase.from("integration_connections").upsert({ provider, status: "requested" }, { onConflict: "org_id,provider" }),
  paymentAccounts: () => supabase.from("payment_accounts").select("id,provider,status,display_name,account_ref,settings"),
  syncJobs: () => supabase.from("sync_jobs").select("*").order("created_at", { ascending: false }).limit(50),
  saveProviderSettings: (table: "integration_connections" | "payment_accounts", provider: string, settings: Record<string, string>, id?: string) =>
    id ? supabase.from(table).update({ settings }).eq("id", id) : supabase.from(table).insert({ provider, settings, status: table === "payment_accounts" ? "not_connected" : "disconnected" }),
  forms: () => supabase.from("forms").select("*, form_fields(*)").order("name"),
  createForm: (name: string) => supabase.from("forms").insert({ name }),
  deleteForm: (id: string) => supabase.from("forms").delete().eq("id", id),
  setFieldRules: (id: string, rules: Record<string, unknown>) => supabase.from("form_fields").update({ rules: rules as never }).eq("id", id),
  deleteFormField: (id: string) => supabase.from("form_fields").delete().eq("id", id),
  addFormField: (form_id: string, label: string, kind: string, sort: number) => supabase.from("form_fields").insert({ form_id, label, kind, sort }),
  async jobReport(id: string) {
    const job = unwrap(await supabase.from("jobs").select(JOB_SELECT).eq("id", id).single());
    const [notes, photos, time, forms] = await Promise.all([
      supabase.from("job_notes").select("body,created_at").eq("job_id", id).order("created_at"),
      supabase.from("job_photos").select("path").eq("job_id", id),
      supabase.from("job_time_entries").select("started_at,ended_at").eq("job_id", id),
      supabase.from("job_forms").select("answers, completed_at, forms(name, form_fields(id,label,sort))").eq("job_id", id),
    ]);
    return { job, notes, photos, time, forms };
  },
  myProfile: (userId: string) => supabase.from("profiles").select("full_name,phone,color").eq("id", userId).single(),
  myPrefs: (userId: string) => supabase.from("user_preferences").select("*").eq("user_id", userId).maybeSingle(),
  savePrefs: (userId: string, patch: Record<string, unknown>) => supabase.from("user_preferences").upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "user_id" }),
  updateProfile: (userId: string, patch: TablesUpdate<"profiles">) => supabase.from("profiles").update(patch).eq("id", userId),
  signOut: () => supabase.auth.signOut(),
  changePassword: (password: string) => supabase.auth.updateUser({ password }),
  mfaFactors: () => supabase.auth.mfa.listFactors(),
  mfaUnenroll: (factorId: string) => supabase.auth.mfa.unenroll({ factorId }),
  mfaEnroll: () => supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Phone ${Date.now()}` }),
  mfaVerify: (factorId: string, code: string) => supabase.auth.mfa.challengeAndVerify({ factorId, code }),
  invoicesForTax: (a: number, b: number) => supabase.from("invoices").select("invoice_no,issue_date,due_date,status,tax_rate,discount,invoice_lines(description,qty,unit_price),clients(name,email)").range(a, b),
  billsForTax: (a: number, b: number) => supabase.from("bills").select("issue_date,paid_at,amount,tax,suppliers(name,abn)").range(a, b),
  expensesForTax: (a: number, b: number) => supabase.from("expenses").select("spent_on,amount,tax").range(a, b),
};

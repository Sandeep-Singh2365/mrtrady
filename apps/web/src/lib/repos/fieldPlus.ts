// Repository for the work.md features: global search, support consent, complete-and-invoice,
// job diary, compliance records (licences, medical, chemicals, weather), calls and snippets.
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";
import { unwrap } from "@/lib/data";

export type SearchHit = { kind: "client" | "site" | "job" | "quote" | "invoice"; id: string; label: string; sub: string | null };
export type DiaryItem = { kind: string; ref_id: string; at: string; user_id: string | null; title: string; body: string | null; path: string | null; meta: Record<string, unknown> };

export const fieldPlusRepo = {
  async globalSearch(q: string): Promise<SearchHit[]> {
    if (!q.trim()) return [];
    return unwrap(await supabase.rpc("global_search", { _q: q, _limit: 6 })) as SearchHit[];
  },
  // Support consent (owner only; enforced in SQL)
  async supportUntil(): Promise<string | null> {
    const org = unwrap(await supabase.rpc("current_org_id")) as string | null;
    if (!org) return null;
    const r = await supabase.from("organizations").select("support_access_until").eq("id", org).maybeSingle();
    return (unwrap(r) as { support_access_until: string | null } | null)?.support_access_until ?? null;
  },
  async setSupportAccess(hours: number): Promise<string | null> {
    return unwrap(await supabase.rpc("set_support_access", { _hours: hours })) as string | null;
  },
  async billTime(jobId: string): Promise<number> { return Number(unwrap(await supabase.rpc("bill_job_time", { _job: jobId })) ?? 0); },
  async scheduleFollowUp(jobId: string, months: number): Promise<string> { return unwrap(await supabase.rpc("schedule_follow_up", { _job: jobId, _months: months })) as string; },
  async completeJob(jobId: string, invoice: boolean, dueDays = 14): Promise<string | null> {
    const due = new Date(Date.now() + dueDays * 86400000).toISOString().slice(0, 10);
    return unwrap(await supabase.rpc("complete_job", { _job: jobId, _invoice: invoice, _due: due })) as string | null;
  },
  async diary(jobId: string): Promise<DiaryItem[]> {
    return unwrap(await supabase.rpc("job_diary", { _job: jobId, _limit: 300 })) as DiaryItem[];
  },
  async addNote(jobId: string, body: string, mentions: string[]) {
    unwrap(await supabase.from("job_notes").insert({ job_id: jobId, body, mentions }));
  },
  // Licences & medical
  licences: async (userId?: string) => {
    let q = supabase.from("staff_licences").select("*").order("expires_on", { ascending: true, nullsFirst: false }).limit(500);
    if (userId) q = q.eq("user_id", userId);
    return unwrap(await q);
  },
  saveLicence: async (row: TablesInsert<"staff_licences">) => unwrap(await supabase.from("staff_licences").insert(row)),
  updateLicence: async (id: string, patch: TablesUpdate<"staff_licences">) => unwrap(await supabase.from("staff_licences").update({ ...patch, alerted_at: null }).eq("id", id)),
  deleteLicence: async (id: string) => unwrap(await supabase.from("staff_licences").delete().eq("id", id)),
  medicalCard: async (userId: string) => unwrap(await supabase.from("medical_cards").select("*").eq("user_id", userId).maybeSingle()),
  saveMedicalCard: async (row: TablesInsert<"medical_cards">) => unwrap(await supabase.from("medical_cards").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "org_id,user_id" })),
  // Chemicals & weather
  chemicals: async (jobId: string) => unwrap(await supabase.from("chemical_applications").select("*").eq("job_id", jobId).order("created_at")),
  addChemical: async (row: TablesInsert<"chemical_applications">) => unwrap(await supabase.from("chemical_applications").insert(row)),
  deleteChemical: async (id: string) => unwrap(await supabase.from("chemical_applications").delete().eq("id", id)),
  weather: async (jobId: string) => unwrap(await supabase.from("weather_snapshots").select("*").eq("job_id", jobId).order("captured_at", { ascending: false }).limit(5)),
  addWeather: async (row: TablesInsert<"weather_snapshots">) => unwrap(await supabase.from("weather_snapshots").insert(row)),
  siteCoords: async (siteId: string) => unwrap(await supabase.from("client_sites").select("lat,lng,address").eq("id", siteId).maybeSingle()) as { lat: number | null; lng: number | null; address: string | null } | null,
  // Calls & snippets
  logCall: async (row: TablesInsert<"call_logs">) => unwrap(await supabase.from("call_logs").insert(row)),
  snippets: async () => unwrap(await supabase.from("message_templates").select("id,key,name,channel,subject,body").order("name")),
  saveSnippet: async (row: TablesInsert<"message_templates">) => unwrap(await supabase.from("message_templates").insert(row)),
  deleteSnippet: async (id: string) => unwrap(await supabase.from("message_templates").delete().eq("id", id)),
};

export const geoRepo = {
  /** The signed-in tech's running timer (job id), if any. */
  openTimer: async (userId: string) => (unwrap(await supabase.from("job_time_entries").select("job_id").eq("user_id", userId).is("ended_at", null).limit(1)) as { job_id: string }[])[0]?.job_id ?? null,
};

export const summaryRepo = {
  materials: async (jobId: string) => unwrap(await supabase.from("job_materials").select("description,qty").eq("job_id", jobId)) as { description: string; qty: number }[],
  certificates: async (jobId: string) => unwrap(await supabase.from("certificates").select("kind,data").eq("job_id", jobId)) as { kind: string; data: unknown }[],
};

export const dispatchRepo = {
  /** Booked minutes per tech on a day (for workload in suggestions). */
  async bookedMinutes(day: Date) {
    const a = new Date(day.getFullYear(), day.getMonth(), day.getDate()).toISOString();
    const b = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).toISOString();
    const rows = unwrap(await supabase.from("jobs").select("assigned_to,scheduled_start,scheduled_end").gte("scheduled_start", a).lt("scheduled_start", b).not("assigned_to", "is", null).limit(1000)) as { assigned_to: string; scheduled_start: string; scheduled_end: string | null }[];
    const m = new Map<string, number>();
    rows.forEach((r) => m.set(r.assigned_to, (m.get(r.assigned_to) ?? 0) + (r.scheduled_end ? (new Date(r.scheduled_end).getTime() - new Date(r.scheduled_start).getTime()) / 60000 : 60)));
    return m;
  },
  expiredLicenceUsers: async () => new Set((unwrap(await supabase.from("staff_licences").select("user_id").lt("expires_on", new Date().toISOString().slice(0, 10))) as { user_id: string }[]).map((r) => r.user_id)),
};

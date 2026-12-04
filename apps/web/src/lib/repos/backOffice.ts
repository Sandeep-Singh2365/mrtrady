/** Stock, payroll, business settings, timesheets and the message outbox. */
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { readPage, searchTerm } from "@mrtrady/domain/paging";

export const backOfficeRepo = {
  stockItemsPage(search: string, a: number, b: number) {
    let q = supabase.from("items").select("*", { count: "exact" }).neq("kind", "labour");
    const term = searchTerm(search);
    if (term) q = q.ilike("name", `%${term}%`);
    return readPage(q.order("name").order("id").range(a, b));
  },
  stockMovesPage: (a: number, b: number) => readPage(supabase.from("stock_movements").select("*, items(name)", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(a, b)),
  trackedItems: () => supabase.from("items").select("id,name,kind,track_stock,stock_qty,reorder_level").eq("track_stock", true).neq("kind", "labour").limit(5000),
  adjustStock: (item_id: string, change: number, reason: string) => supabase.from("stock_movements").insert({ item_id, change, reason }),
  updateItem: (id: string, patch: TablesUpdate<"items">) => supabase.from("items").update(patch).eq("id", id),
  payrollWeek: (from: Date, to: Date) => Promise.all([
    supabase.from("profiles").select("*").eq("active", true).order("full_name"),
    supabase.from("timesheets").select("*").gte("clock_in", from.toISOString()).lte("clock_in", to.toISOString()).not("clock_out", "is", null),
    supabase.from("bills").select("*, suppliers(*)").is("paid_at", null),
  ]),
  setHourlyRate: (id: string, rate: number) => supabase.from("profiles").update({ hourly_rate: rate }).eq("id", id),
  updateSupplier: (id: string, patch: TablesUpdate<"suppliers">) => supabase.from("suppliers").update(patch).eq("id", id),
  updateSettings: (id: number, patch: Record<string, unknown>) => supabase.from("business_settings").update(patch as never).eq("id", id),
  timesheetsPage(f: { week: Date; end: Date; person: string }, a: number, b: number) {
    let q = supabase.from("timesheets").select("*, profiles(full_name)", { count: "exact" }).gte("clock_in", f.week.toISOString()).lt("clock_in", f.end.toISOString());
    if (f.person) q = q.eq("user_id", f.person);
    return readPage(q.order("clock_in").order("id").range(a, b));
  },
  timesheetsRange: (week: Date, end: Date, a: number, b: number) => supabase.from("timesheets").select("*, profiles(full_name)").gte("clock_in", week.toISOString()).lt("clock_in", end.toISOString()).order("clock_in").order("id").range(a, b),
  weekTotals: (week: Date, end: Date, person: string) => supabase.rpc("timesheet_week_totals", { _from: week.toISOString(), _to: end.toISOString(), ...(person ? { _user: person } : {}) }),
  approveWeek: (week: Date, end: Date) => supabase.from("timesheets").update({ approved: true }).gte("clock_in", week.toISOString()).lt("clock_in", end.toISOString()).not("clock_out", "is", null),
  updateTimesheet: (id: string, patch: TablesUpdate<"timesheets">) => supabase.from("timesheets").update(patch).eq("id", id),
  templates: () => supabase.from("message_templates").select("*").order("name"),
  updateTemplate: (id: string, patch: TablesUpdate<"message_templates">) => supabase.from("message_templates").update(patch).eq("id", id),
  messageLogPage(f: { search: string; fStatus: string; fChannel: string }, a: number, b: number) {
    let q = supabase.from("message_log").select("*", { count: "exact" });
    const term = searchTerm(f.search);
    if (term) q = q.or(`to_addr.ilike.%${term}%,subject.ilike.%${term}%`);
    if (f.fStatus) q = q.eq("status", f.fStatus);
    if (f.fChannel) q = q.eq("channel", f.fChannel);
    return readPage(q.order("created_at", { ascending: false }).order("id").range(a, b));
  },
  runAutomations: () => Promise.all([supabase.rpc("queue_reminders"), supabase.rpc("generate_recurring_jobs"), supabase.rpc("queue_followups")]),
};

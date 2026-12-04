/** Stock, payroll, business settings, timesheets and the message outbox. */
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/backOffice.ts
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { db } from "../../data-access/request-db";

export const backOfficeRepo = {
  async stockItemsPage(search: string, a: number, b: number) {
    let q = db.from("items").select("*", { count: "exact" }).neq("kind", "labour");
    const term = searchTerm(search);
    if (term) q = q.ilike("name", `%${term}%`);
    return await readPage(q.order("name").order("id").range(a, b));
  },
  stockMovesPage: async (a: number, b: number) => await readPage(db.from("stock_movements").select("*, items(name)", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(a, b)),
  trackedItems: async () => await db.from("items").select("id,name,kind,track_stock,stock_qty,reorder_level").eq("track_stock", true).neq("kind", "labour").limit(5000),
  adjustStock: async (item_id: string, change: number, reason: string) => await db.from("stock_movements").insert({ item_id, change, reason }),
  updateItem: async (id: string, patch: TablesUpdate<"items">) => await db.from("items").update(patch).eq("id", id),
  payrollWeek: async (from: Date, to: Date) => await Promise.all([
    db.from("profiles").select("*").eq("active", true).order("full_name"),
    db.from("timesheets").select("*").gte("clock_in", from.toISOString()).lte("clock_in", to.toISOString()).not("clock_out", "is", null),
    db.from("bills").select("*, suppliers(*)").is("paid_at", null),
  ]),
  setHourlyRate: async (id: string, rate: number) => await db.from("profiles").update({ hourly_rate: rate }).eq("id", id),
  updateSupplier: async (id: string, patch: TablesUpdate<"suppliers">) => await db.from("suppliers").update(patch).eq("id", id),
  updateSettings: async (id: number, patch: Record<string, unknown>) => await db.from("business_settings").update(patch as never).eq("id", id),
  async timesheetsPage(f: { week: Date; end: Date; person: string }, a: number, b: number) {
    let q = db.from("timesheets").select("*, profiles(full_name)", { count: "exact" }).gte("clock_in", f.week.toISOString()).lt("clock_in", f.end.toISOString());
    if (f.person) q = q.eq("user_id", f.person);
    return await readPage(q.order("clock_in").order("id").range(a, b));
  },
  timesheetsRange: async (week: Date, end: Date, a: number, b: number) => await db.from("timesheets").select("*, profiles(full_name)").gte("clock_in", week.toISOString()).lt("clock_in", end.toISOString()).order("clock_in").order("id").range(a, b),
  weekTotals: async (week: Date, end: Date, person: string) => await db.rpc("timesheet_week_totals", { _from: week.toISOString(), _to: end.toISOString(), ...(person ? { _user: person } : {}) }),
  approveWeek: async (week: Date, end: Date) => await db.from("timesheets").update({ approved: true }).gte("clock_in", week.toISOString()).lt("clock_in", end.toISOString()).not("clock_out", "is", null),
  updateTimesheet: async (id: string, patch: TablesUpdate<"timesheets">) => await db.from("timesheets").update(patch).eq("id", id),
  templates: async () => await db.from("message_templates").select("*").order("name"),
  updateTemplate: async (id: string, patch: TablesUpdate<"message_templates">) => await db.from("message_templates").update(patch).eq("id", id),
  async messageLogPage(f: { search: string; fStatus: string; fChannel: string }, a: number, b: number) {
    let q = db.from("message_log").select("*", { count: "exact" });
    const term = searchTerm(f.search);
    if (term) q = q.or(`to_addr.ilike.%${term}%,subject.ilike.%${term}%`);
    if (f.fStatus) q = q.eq("status", f.fStatus);
    if (f.fChannel) q = q.eq("channel", f.fChannel);
    return await readPage(q.order("created_at", { ascending: false }).order("id").range(a, b));
  },
  runAutomations: async () => await Promise.all([db.rpc("queue_reminders"), db.rpc("generate_recurring_jobs"), db.rpc("queue_followups")]),
};

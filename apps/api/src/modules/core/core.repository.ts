// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/core.ts
import { whenRange, type Sort, type When } from "@mrtrady/domain/quickRanges";
import { JOB_SELECT } from "@mrtrady/domain/results";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { parse, clientInput, docInput, itemInput, jobInput } from "@mrtrady/domain/dto";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";
import { db, userNow } from "../../data-access/request-db";
import { format } from "date-fns";

export const coreRepo = {
  dashboardSummary: async () => await db.rpc("dashboard_summary"),
  createInvoice: async (input: { client_id: string; tax_rate: number; due_date: string }) => await db.from("invoices").insert(parse(docInput, input) as typeof input).select("id").single(),
  uninvoicedCompleted: async () => await db.rpc("uninvoiced_completed_jobs"),
  updateItem: async (id: string, p: TablesUpdate<"items">) => await db.from("items").update(p).eq("id", id),
  createItem: async (input: { name: string; kind: string; unit_price: string }) => await db.from("items").insert({ ...(parse(itemInput, { ...input, unit_price: input.unit_price }) as unknown as typeof input), unit_price: Number(input.unit_price) }),
  acceptInvitation: async (token: string) => await db.rpc("accept_invitation", { _token: token }),
  createOrganization: async (f: { name: string; trade: string; country: string; abn: string }) => await db.rpc("create_organization", { _name: f.name, _trade: f.trade, _country: f.country, ...(f.abn ? { _abn: f.abn } : {}) }),
  joinOrganization: async (code: string) => await db.rpc("join_organization", { _code: code }),
  qualitySummary: async () => await db.rpc("quality_summary"),
  callbacksPage: async (a: number, b: number) => await readPage(db.from("jobs").select("id,job_no,title,callback_of,clients(name)", { count: "exact" }).not("callback_of", "is", null).order("created_at", { ascending: false }).order("id").range(a, b)),
  jobNumbers: async (ids: string[]) => await db.from("jobs").select("id,job_no").in("id", ids),
  jobIdByNumber: async (no: number) => await db.from("jobs").select("id").eq("job_no", no).maybeSingle(),
  createCertificate: async (row: TablesInsert<"certificates">) => await db.from("certificates").insert(row),
  deleteCertificate: async (id: string) => await db.from("certificates").delete().eq("id", id),
  helpFeedback: async (article_id: string, helpful: boolean) => await db.from("help_feedback").insert({ article_id, helpful }),
  async clientsPage(f: { archived: boolean; tag: string; q: string }, a: number, b: number) {
    let query = db.rpc("search_clients", { _q: searchTerm(f.q), _archived: f.archived }, { count: "exact" }).select("*, client_sites(id)");
    if (f.tag) query = query.contains("tags", [f.tag]);
    return await readPage(query.order("name").order("id").range(a, b));
  },
  /** Client + main site in one database transaction. */
  async createClient(input: { name: string; contact_name: string; email: string; phone: string; billing_address: string }) {
    const row = parse(clientInput, input);
    const { data, error } = await db.rpc("create_client_with_site", { _client: row as never, _site_address: row.billing_address ?? "" });
    if (error) throw error;
    return { id: data as string };
  },
  /** Validated job creation (title required, empty pickers become null). */
  async createJob(input: Record<string, unknown>) {
    const row = parse(jobInput, input) as TablesInsert<"jobs">;
    const { data, error } = await db.from("jobs").insert(row).select("id").single();
    if (error) throw error;
    return data;
  },
  async invoicesPage(f: { archived: boolean; tag: string; q: string; when?: When | undefined; sort?: Sort | undefined }, a: number, b: number) {
    let query = db.rpc("search_invoices", { _q: searchTerm(f.q), _archived: f.archived }, { count: "exact" }).select("*, clients(name), invoice_lines(qty,unit_price)");
    if (f.tag) query = query.contains("tags", [f.tag]);
    if (f.when) {
      const r = whenRange(f.when, userNow()); const d = (x: Date) => format(x, "yyyy-MM-dd");   // the user's calendar date
      if (f.when === "overdue") { query = query.lt("due_date", d(new Date())).eq("status", "sent"); }
      else if (r.none) query = query.is("due_date", null);
      else { if (r.from) query = query.gte("due_date", d(r.from)); if (r.to) query = query.lt("due_date", d(r.to)); }
    }
    const col = f.sort && ["invoice_no", "due_date", "issue_date", "status"].includes(f.sort.col) ? f.sort.col : null;
    query = col ? query.order(col, { ascending: f.sort!.dir === "asc", nullsFirst: false }) : query.order("created_at", { ascending: false });
    return await readPage(query.order("id").range(a, b));
  },
  async itemsPage(q: string, a: number, b: number) {
    let query = db.from("items").select("*", { count: "exact" });
    const term = searchTerm(q);
    if (term) query = query.or(`name.ilike.%${term}%,category.ilike.%${term}%`);
    return await readPage(query.order("name").order("id").range(a, b));
  },
  async certificatesPage(f: { search: string; fKind: string }, a: number, b: number) {
    let q = db.from("certificates").select("*", { count: "exact" });
    const term = searchTerm(f.search);
    if (term) q = q.or(`cert_no.ilike.%${term}%,practitioner.ilike.%${term}%,licence_no.ilike.%${term}%`);
    if (f.fKind) q = q.eq("kind", f.fKind);
    return await readPage(q.order("created_at", { ascending: false }).order("id").range(a, b));
  },
  async setupCounts() {
    const c = async (t: "clients" | "items" | "jobs" | "invoices") => (await db.from(t).select("id", { count: "exact", head: true })).count ?? 0;
    return await Promise.all([db.from("business_settings").select("abn,logo_url,payment_details").limit(1).maybeSingle(), c("clients"), c("items"), c("jobs"), c("invoices"), db.rpc("current_org_id").then(async (r) => (await db.from("organization_members").select("id", { count: "exact", head: true }).eq("org_id", r.data ?? "")).count ?? 0)] as const);
  },
  dashboardJobs: async (from: string, to: string) => await Promise.all([
    db.from("jobs").select(JOB_SELECT).gte("scheduled_start", from).lt("scheduled_start", to).order("scheduled_start"),
    db.from("jobs").select(JOB_SELECT).is("scheduled_start", null).in("status", ["work_order", "quote"]).eq("archived", false).order("created_at", { ascending: false }).limit(50),
  ]),
};

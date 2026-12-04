import { whenRange, type Sort, type When } from "@mrtrady/domain/quickRanges";
/** Core business records: clients, invoices, items, certificates, dashboard, onboarding and help. */
import { supabase } from "@/integrations/supabase/client";
import { JOB_SELECT } from "@/lib/data";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { parse, clientInput, docInput, itemInput, jobInput } from "@mrtrady/domain/dto";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";

export const coreRepo = {
  dashboardSummary: () => supabase.rpc("dashboard_summary"),
  createInvoice: (input: { client_id: string; tax_rate: number; due_date: string }) => supabase.from("invoices").insert(parse(docInput, input) as typeof input).select("id").single(),
  uninvoicedCompleted: () => supabase.rpc("uninvoiced_completed_jobs"),
  updateItem: (id: string, p: TablesUpdate<"items">) => supabase.from("items").update(p).eq("id", id),
  createItem: (input: { name: string; kind: string; unit_price: string }) => supabase.from("items").insert({ ...(parse(itemInput, { ...input, unit_price: input.unit_price }) as unknown as typeof input), unit_price: Number(input.unit_price) }),
  acceptInvitation: (token: string) => supabase.rpc("accept_invitation", { _token: token }),
  createOrganization: (f: { name: string; trade: string; country: string; abn: string }) => supabase.rpc("create_organization", { _name: f.name, _trade: f.trade, _country: f.country, ...(f.abn ? { _abn: f.abn } : {}) }),
  joinOrganization: (code: string) => supabase.rpc("join_organization", { _code: code }),
  qualitySummary: () => supabase.rpc("quality_summary"),
  callbacksPage: (a: number, b: number) => readPage(supabase.from("jobs").select("id,job_no,title,callback_of,clients(name)", { count: "exact" }).not("callback_of", "is", null).order("created_at", { ascending: false }).order("id").range(a, b)),
  jobNumbers: (ids: string[]) => supabase.from("jobs").select("id,job_no").in("id", ids),
  jobIdByNumber: (no: number) => supabase.from("jobs").select("id").eq("job_no", no).maybeSingle(),
  createCertificate: (row: TablesInsert<"certificates">) => supabase.from("certificates").insert(row),
  deleteCertificate: (id: string) => supabase.from("certificates").delete().eq("id", id),
  helpFeedback: (article_id: string, helpful: boolean) => supabase.from("help_feedback").insert({ article_id, helpful }),
  clientsPage(f: { archived: boolean; tag: string; q: string }, a: number, b: number) {
    let query = supabase.rpc("search_clients", { _q: searchTerm(f.q), _archived: f.archived }, { count: "exact" }).select("*, client_sites(id)");
    if (f.tag) query = query.contains("tags", [f.tag]);
    return readPage(query.order("name").order("id").range(a, b));
  },
  /** Client + main site in one database transaction. */
  async createClient(input: { name: string; contact_name: string; email: string; phone: string; billing_address: string }) {
    const row = parse(clientInput, input);
    const { data, error } = await supabase.rpc("create_client_with_site", { _client: row as never, _site_address: row.billing_address ?? "" });
    if (error) throw error;
    return { id: data as string };
  },
  /** Validated job creation (title required, empty pickers become null). */
  async createJob(input: Record<string, unknown>) {
    const row = parse(jobInput, input) as TablesInsert<"jobs">;
    const { data, error } = await supabase.from("jobs").insert(row).select("id").single();
    if (error) throw error;
    return data;
  },

  invoicesPage(f: { archived: boolean; tag: string; q: string; when?: When | undefined; sort?: Sort | undefined }, a: number, b: number) {
    let query = supabase.rpc("search_invoices", { _q: searchTerm(f.q), _archived: f.archived }, { count: "exact" }).select("*, clients(name), invoice_lines(qty,unit_price)");
    if (f.tag) query = query.contains("tags", [f.tag]);
    if (f.when) {
      const r = whenRange(f.when); const d = (x: Date) => x.toISOString().slice(0, 10);
      if (f.when === "overdue") { query = query.lt("due_date", d(new Date())).eq("status", "sent"); }
      else if (r.none) query = query.is("due_date", null);
      else { if (r.from) query = query.gte("due_date", d(r.from)); if (r.to) query = query.lt("due_date", d(r.to)); }
    }
    const col = f.sort && ["invoice_no", "due_date", "issue_date", "status"].includes(f.sort.col) ? f.sort.col : null;
    query = col ? query.order(col, { ascending: f.sort!.dir === "asc", nullsFirst: false }) : query.order("created_at", { ascending: false });
    return readPage(query.order("id").range(a, b));
  },
  itemsPage(q: string, a: number, b: number) {
    let query = supabase.from("items").select("*", { count: "exact" });
    const term = searchTerm(q);
    if (term) query = query.or(`name.ilike.%${term}%,category.ilike.%${term}%`);
    return readPage(query.order("name").order("id").range(a, b));
  },
  certificatesPage(f: { search: string; fKind: string }, a: number, b: number) {
    let q = supabase.from("certificates").select("*", { count: "exact" });
    const term = searchTerm(f.search);
    if (term) q = q.or(`cert_no.ilike.%${term}%,practitioner.ilike.%${term}%,licence_no.ilike.%${term}%`);
    if (f.fKind) q = q.eq("kind", f.fKind);
    return readPage(q.order("created_at", { ascending: false }).order("id").range(a, b));
  },
  setupCounts() {
    const c = async (t: "clients" | "items" | "jobs" | "invoices") => (await supabase.from(t).select("id", { count: "exact", head: true })).count ?? 0;
    return Promise.all([supabase.from("business_settings").select("abn,logo_url,payment_details").limit(1).maybeSingle(), c("clients"), c("items"), c("jobs"), c("invoices"), supabase.rpc("current_org_id").then(async (r) => (await supabase.from("organization_members").select("id", { count: "exact", head: true }).eq("org_id", r.data ?? "")).count ?? 0)] as const);
  },
  dashboardJobs: (from: string, to: string) => Promise.all([
    supabase.from("jobs").select(JOB_SELECT).gte("scheduled_start", from).lt("scheduled_start", to).order("scheduled_start"),
    supabase.from("jobs").select(JOB_SELECT).is("scheduled_start", null).in("status", ["work_order", "quote"]).eq("archived", false).order("created_at", { ascending: false }).limit(50),
  ]),
};

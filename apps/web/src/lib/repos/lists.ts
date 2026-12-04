import { whenRange, type Sort, type When } from "@mrtrady/domain/quickRanges";
/** Paged, database-searched lists for jobs, quotes, requests and purchase orders. */
import { supabase } from "@/integrations/supabase/client";
import { JOB_SELECT } from "@/lib/data";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { parse } from "@mrtrady/domain/dto";
import { docInput } from "@mrtrady/domain/dto";

const JOB_SORT = ["job_no", "title", "scheduled_start", "status", "created_at"];

export const listsRepo = {

  jobsPage(f: { q: string; archived: boolean; status: string; tag: string; when?: When | undefined; sort?: Sort | undefined }, a: number, b: number) {
    let query = supabase.rpc("search_jobs", { _q: f.q, _archived: f.archived, _status: f.status, _tag: f.tag }, { count: "exact" }).select(JOB_SELECT);
    if (f.when) {
      const r = whenRange(f.when);
      if (r.none) query = query.is("scheduled_start", null);
      if (r.from) query = query.gte("scheduled_start", r.from.toISOString());
      if (r.to) query = query.lt("scheduled_start", r.to.toISOString());
      if (f.when === "overdue") query = query.not("status", "in", "(completed,invoiced,paid,cancelled)");
    }
    const col = f.sort && JOB_SORT.includes(f.sort.col) ? f.sort.col : null;
    query = col ? query.order(col, { ascending: f.sort!.dir === "asc", nullsFirst: false }) : f.when && f.when !== "unscheduled" ? query.order("scheduled_start") : query.order("created_at", { ascending: false });
    return readPage(query.order("id").range(a, b));
  },
  quotesPage(f: { archived: boolean; tag: string; q: string; when?: When | undefined; sort?: Sort | undefined }, a: number, b: number) {
    let query = supabase.rpc("search_quotes", { _q: searchTerm(f.q), _archived: f.archived }, { count: "exact" }).select("*, clients(name), quote_lines(qty,unit_price)");
    if (f.tag) query = query.contains("tags", [f.tag]);
    if (f.when) {
      const r = whenRange(f.when); const d = (x: Date) => x.toISOString().slice(0, 10);
      if (f.when === "overdue") { query = query.lt("valid_until", d(new Date())).eq("status", "sent"); }
      else if (r.none) query = query.is("issue_date", null);
      else { if (r.from) query = query.gte("issue_date", d(r.from)); if (r.to) query = query.lt("issue_date", d(r.to)); }
    }
    const col = f.sort && ["quote_no", "issue_date", "status", "valid_until"].includes(f.sort.col) ? f.sort.col : null;
    query = col ? query.order(col, { ascending: f.sort!.dir === "asc", nullsFirst: false }) : query.order("created_at", { ascending: false });
    return readPage(query.order("id").range(a, b));
  },
  createQuote: (input: { client_id: string; tax_rate: number }) => supabase.from("quotes").insert(parse(docInput, input) as { client_id: string; tax_rate: number }).select("id").single(),
  requestsPage(f: { q: string; status: string }, a: number, b: number) {
    let query = supabase.from("requests").select("*", { count: "exact" });
    if (f.status) query = query.eq("status", f.status);
    const term = searchTerm(f.q);
    if (term) query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%,description.ilike.%${term}%`);
    return readPage(query.order("created_at", { ascending: false }).order("id").range(a, b));
  },
  archiveRequest: (id: string) => supabase.from("requests").update({ status: "archived" }).eq("id", id),
  purchaseOrdersPage(search: string, from: number, to: number) {
    let q = supabase.from("purchase_orders").select("*, suppliers(name,email), jobs(job_no,title), po_lines(*)", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(from, to);
    const term = searchTerm(search);
    if (term) q = q.or(`po_no.eq.${Number(term) || -1},notes.ilike.%${term}%`);
    return readPage(q);
  },
  suppliers: () => supabase.from("suppliers").select("id,name").order("name"),
};

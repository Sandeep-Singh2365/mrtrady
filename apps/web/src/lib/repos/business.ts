/** Reads spanning the whole business: group summary, global search, activity log, sales packages, memberships, divisions. */
import { supabase } from "@/integrations/supabase/client";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { safeTerm } from "@/lib/repos/clients";

const ACCESS_ENTITIES = ["organization_members", "invitations", "custom_roles", "role_permissions", "member_permission_overrides", "staff_permissions"];

export const businessRepo = {
  mySummary: () => supabase.rpc("my_business_summary"),
  async globalSearch(raw: string) {
    const term = safeTerm(raw);
    const num = /^\d+$/.test(term) ? Number(term) : null;
    const like = `%${term}%`;
    const [jobs, clients, quotes, invoices] = await Promise.all([
      supabase.from("jobs").select("id,job_no,title,status").or(`title.ilike.${like},description.ilike.${like}${num ? `,job_no.eq.${num}` : ""}`).limit(20),
      supabase.rpc("search_clients", { _q: term, _archived: false }).select("id,name,email,phone").limit(20),
      supabase.rpc("search_quotes", { _q: term }).select("id,quote_no,title,status").limit(20),
      supabase.rpc("search_invoices", { _q: term }).select("id,invoice_no,status,clients(name)").limit(20),
    ]);
    return { jobs: jobs.data ?? [], clients: clients.data ?? [], quotes: quotes.data ?? [], invoices: (invoices.data ?? []) as unknown as { id: string; invoice_no: number; status: string; clients: { name: string } | null }[] };
  },
  auditPage(f: { entity: string; who: string; action: string; from: string; to: string; access?: string[] }, a: number, b: number) {
    let q = supabase.from("audit_log").select("*", { count: "exact" });
    if (f.entity === "access") q = q.in("entity", f.access ?? ACCESS_ENTITIES);
    else if (f.entity) q = q.eq("entity", f.entity);
    if (f.who) q = q.eq("user_id", f.who);
    if (f.action) q = q.eq("action", f.action);
    if (f.from) q = q.gte("created_at", new Date(f.from).toISOString());
    if (f.to) q = q.lt("created_at", new Date(new Date(f.to).getTime() + 864e5).toISOString());
    return readPage(q.order("created_at", { ascending: false }).order("id").range(a, b));
  },
  catalog: () => supabase.from("catalog_packages").select("*").order("category").order("price"),
  membershipsPage(f: { q: string; onlyActive: boolean }, a: number, b: number) {
    let query = supabase.from("memberships").select("*, clients(name)", { count: "exact" });
    const term = searchTerm(f.q); if (term) query = query.ilike("name", `%${term}%`);
    if (f.onlyActive) query = query.eq("active", true);
    return readPage(query.order("created_at", { ascending: false }).order("id").range(a, b));
  },
  activeMembershipPrices: () => supabase.from("memberships").select("price,interval").eq("active", true).limit(5000),
  campaignsPage: (a: number, b: number) => readPage(supabase.from("campaigns").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(a, b)),
  divisions: () => supabase.from("divisions").select("*").order("name"),
};

/** Reads for tools, contracts, service plans and supplier price files. */
import { supabase } from "@/integrations/supabase/client";
import { readPage, searchTerm } from "@mrtrady/domain/paging";

export const operationsRepo = {
  toolsPage: (search: string, from: number, to: number) => {
    let q = supabase.from("tools").select("*", { count: "exact" });
    const term = searchTerm(search);
    if (term) q = q.or(`name.ilike.%${term}%,serial.ilike.%${term}%,rego.ilike.%${term}%`);
    return readPage(q.order("name").order("id").range(from, to));
  },
  contractsPage: (search: string, from: number, to: number) => {
    let q = supabase.from("contracts").select("*, clients(name)", { count: "exact" });
    const term = searchTerm(search);
    if (term) q = q.ilike("title", `%${term}%`);
    return readPage(q.order("created_at", { ascending: false }).order("id").range(from, to));
  },
  businessSettings: () => supabase.from("business_settings").select("*").limit(1).single(),
  servicePlans: () => supabase.from("service_plans").select("*, clients(name)").order("next_visit"),
  generateServiceVisits: () => supabase.rpc("generate_service_plan_jobs"),
  supplierItems: (supplier: string) => supabase.from("items").select("id, sku, markup_pct").eq("supplier", supplier),
};

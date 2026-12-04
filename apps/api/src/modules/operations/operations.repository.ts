/** Reads for tools, contracts, service plans and supplier price files. */
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/operations.ts
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { db } from "../../data-access/request-db";

export const operationsRepo = {
  toolsPage: async (search: string, from: number, to: number) => {
    let q = db.from("tools").select("*", { count: "exact" });
    const term = searchTerm(search);
    if (term) q = q.or(`name.ilike.%${term}%,serial.ilike.%${term}%,rego.ilike.%${term}%`);
    return await readPage(q.order("name").order("id").range(from, to));
  },
  contractsPage: async (search: string, from: number, to: number) => {
    let q = db.from("contracts").select("*, clients(name)", { count: "exact" });
    const term = searchTerm(search);
    if (term) q = q.ilike("title", `%${term}%`);
    return await readPage(q.order("created_at", { ascending: false }).order("id").range(from, to));
  },
  businessSettings: async () => await db.from("business_settings").select("*").limit(1).single(),
  servicePlans: async () => await db.from("service_plans").select("*, clients(name)").order("next_visit"),
  generateServiceVisits: async () => await db.rpc("generate_service_plan_jobs"),
  supplierItems: async (supplier: string) => await db.from("items").select("id, sku, markup_pct").eq("supplier", supplier),
};

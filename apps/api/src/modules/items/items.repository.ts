// Price book lookups for document line editors (one small page per keystroke).
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/items.ts
import { unwrap } from "@mrtrady/domain/results";
import { safeTerm } from "@mrtrady/domain/clients";
import { db } from "../../data-access/request-db";
import type { PriceItem } from "@mrtrady/domain/items";

export const itemsRepo = {
  async search(term: string, limit = 8): Promise<PriceItem[]> {
    const t = safeTerm(term);
    let q = db.from("items").select("id,name,description,unit_price,cost_price,kind,sku,is_favourite,duration_minutes").eq("active", true).order("is_favourite", { ascending: false }).order("name").limit(limit);
    if (t) q = q.or(`name.ilike.%${t}%,sku.ilike.%${t}%,description.ilike.%${t}%`);
    return unwrap(await q) as PriceItem[];
  },
  async favourites(limit = 12): Promise<PriceItem[]> {
    return unwrap(await db.from("items").select("id,name,description,unit_price,cost_price,kind,sku,is_favourite,duration_minutes").eq("active", true).eq("is_favourite", true).order("name").limit(limit)) as PriceItem[];
  },
};

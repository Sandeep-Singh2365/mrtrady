// Price book lookups for document line editors (one small page per keystroke).
import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";
import { safeTerm } from "@/lib/repos/clients";

export type PriceItem = { id: string; name: string; description: string | null; unit_price: number; cost_price: number; kind: string; sku: string | null; is_favourite?: boolean; duration_minutes?: number | null };

export const itemsRepo = {
  async search(term: string, limit = 8): Promise<PriceItem[]> {
    const t = safeTerm(term);
    let q = supabase.from("items").select("id,name,description,unit_price,cost_price,kind,sku,is_favourite,duration_minutes").eq("active", true).order("is_favourite", { ascending: false }).order("name").limit(limit);
    if (t) q = q.or(`name.ilike.%${t}%,sku.ilike.%${t}%,description.ilike.%${t}%`);
    return unwrap(await q) as PriceItem[];
  },
  async favourites(limit = 12): Promise<PriceItem[]> {
    return unwrap(await supabase.from("items").select("id,name,description,unit_price,cost_price,kind,sku,is_favourite,duration_minutes").eq("active", true).eq("is_favourite", true).order("name").limit(limit)) as PriceItem[];
  },
};

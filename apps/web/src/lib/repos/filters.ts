import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";
import type { Json } from "@mrtrady/domain/database.types";

export const filtersRepo = {
  list: async (list: string) => unwrap(await supabase.from("saved_filters").select("*").eq("list", list).order("created_at")),
  create: async (list: string, name: string, params: Record<string, unknown>) => unwrap(await supabase.from("saved_filters").insert({ list, name, params: params as Json })),
  remove: async (id: string) => unwrap(await supabase.from("saved_filters").delete().eq("id", id)),
};

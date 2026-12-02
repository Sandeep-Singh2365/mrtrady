import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";

export const tagsRepo = {
  list: async () => unwrap(await supabase.from("tags").select("*").order("name")),
  create: async (name: string, color: string) => unwrap(await supabase.from("tags").insert({ name, color }).select("id").single()),
  setColor: async (id: string, color: string) => unwrap(await supabase.from("tags").update({ color }).eq("id", id)),
  remove: async (id: string) => unwrap(await supabase.from("tags").delete().eq("id", id)),
};

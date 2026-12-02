import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";

export const accessRepo = {
  customRoles: async () => unwrap(await supabase.from("custom_roles").select("*").order("name")),
  rename: async (id: string, name: string) => unwrap(await supabase.from("custom_roles").update({ name }).eq("id", id)),
};

import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";
export const divisionsRepo = { active: async () => unwrap(await supabase.from("divisions").select("*").eq("active", true).order("name")) };

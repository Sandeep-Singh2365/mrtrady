import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";
export const helpRepo = { articles: async () => unwrap(await supabase.from("help_articles").select("*").order("category").order("sort")) };

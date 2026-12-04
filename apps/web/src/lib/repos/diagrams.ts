import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";
import type { Json } from "@mrtrady/domain/database.types";

export const diagramsRepo = {
  forJob: async (jobId: string) => unwrap(await supabase.from("site_diagrams").select("*").eq("job_id", jobId).order("created_at")),
  create: async (jobId: string, title: string) => unwrap(await supabase.from("site_diagrams").insert({ job_id: jobId, title }).select("id").single()),
  rename: async (id: string, title: string) => unwrap(await supabase.from("site_diagrams").update({ title }).eq("id", id)),
  remove: async (id: string) => unwrap(await supabase.from("site_diagrams").delete().eq("id", id)),
  save: async (id: string, data: unknown) => unwrap(await supabase.from("site_diagrams").update({ data: data as Json, updated_at: new Date().toISOString() }).eq("id", id)),
};

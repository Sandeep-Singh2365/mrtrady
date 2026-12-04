/** Job detail screen: one load for the job and its diary, plus timer, photo and quote commands. */
import { supabase } from "@/integrations/supabase/client";
import { JOB_SELECT, unwrap } from "@/lib/data";
import { parse } from "@mrtrady/domain/dto";
import { docInput } from "@mrtrady/domain/dto";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";

export const jobScreenRepo = {
  update: (id: string, patch: TablesUpdate<"jobs">) => supabase.from("jobs").update(patch).eq("id", id),
  startTimer: (id: string, lat: number | null, lng: number | null) => supabase.from("job_time_entries").insert({ job_id: id, lat, lng }),
  stopTimer: (entryId: string) => supabase.from("job_time_entries").update({ ended_at: new Date().toISOString() }).eq("id", entryId),
  uploadFile: (path: string, blob: Blob, contentType: string) => supabase.storage.from("job-files").upload(path, blob, { contentType }),
  createQuoteFromJob: (input: { client_id: string; job_id: string; title: string; tax_rate: number }) => supabase.from("quotes").insert(parse(docInput, input) as typeof input).select("id").single(),
  latestInvoice: async (jobId: string) => unwrap(await supabase.from("invoices").select("id").eq("job_id", jobId).neq("status", "void").order("issue_date", { ascending: false }).limit(1)).at(0)?.id ?? null,
  tagPhoto: (id: string, tag: string | null) => supabase.from("job_photos").update({ tag: tag }).eq("id", id),
  async load(id: string) {
    const job = unwrap(await supabase.from("jobs").select(JOB_SELECT).eq("id", id).single());
    const [notes, photos, time, activity] = await Promise.all([
      supabase.from("job_notes").select("*, profiles(full_name)").eq("job_id", id).order("created_at", { ascending: false }),
      supabase.from("job_photos").select("*").eq("job_id", id).order("created_at"),
      supabase.from("job_time_entries").select("*, profiles(full_name)").eq("job_id", id).order("started_at", { ascending: false }),
      supabase.from("activity_log").select("*, profiles(full_name)").eq("job_id", id).order("created_at", { ascending: false }),
    ]);
    return { job, notes, photos, time, activity };
  },
};

/** Job detail screen: one load for the job and its diary, plus timer, photo and quote commands. */
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/jobDetail.ts
import { JOB_SELECT, unwrap } from "@mrtrady/domain/results";
import { parse, docInput } from "@mrtrady/domain/dto";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";

export const jobScreenRepo = {
  update: async (id: string, patch: TablesUpdate<"jobs">) => await db.from("jobs").update(patch).eq("id", id),
  startTimer: async (id: string, lat: number | null, lng: number | null) => await db.from("job_time_entries").insert({ job_id: id, lat, lng }),
  stopTimer: async (entryId: string) => await db.from("job_time_entries").update({ ended_at: new Date().toISOString() }).eq("id", entryId),
  createQuoteFromJob: async (input: { client_id: string; job_id: string; title: string; tax_rate: number }) => await db.from("quotes").insert(parse(docInput, input) as typeof input).select("id").single(),
  latestInvoice: async (jobId: string) => unwrap(await db.from("invoices").select("id").eq("job_id", jobId).neq("status", "void").order("issue_date", { ascending: false }).limit(1)).at(0)?.id ?? null,
  tagPhoto: async (id: string, tag: string | null) => await db.from("job_photos").update({ tag: tag }).eq("id", id),
  async load(id: string) {
    const job = unwrap(await db.from("jobs").select(JOB_SELECT).eq("id", id).single());
    const [notes, photos, time, activity] = await Promise.all([
      db.from("job_notes").select("*, profiles(full_name)").eq("job_id", id).order("created_at", { ascending: false }),
      db.from("job_photos").select("*").eq("job_id", id).order("created_at"),
      db.from("job_time_entries").select("*, profiles(full_name)").eq("job_id", id).order("started_at", { ascending: false }),
      db.from("activity_log").select("*, profiles(full_name)").eq("job_id", id).order("created_at", { ascending: false }),
    ]);
    return { job, notes, photos, time, activity };
  },
};

// Jobs repository: bounded reads for the schedule and job pickers (no whole-table downloads).
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/jobs.ts
import { JOB_SELECT, unwrap } from "@mrtrady/domain/results";
import { safeTerm } from "@mrtrady/domain/clients";
import { db } from "../../data-access/request-db";
import type { JobOption } from "@mrtrady/domain/jobs";
import { OPEN_STATUSES, UNSCHEDULED_LIMIT } from "@mrtrady/domain/jobs";

export const jobsRepo = {
  /** Jobs booked in [from, to) plus the newest unscheduled open jobs — everything the dispatch board shows. */
  async forSchedule(from: Date, to: Date) {
    const [booked, unscheduled] = await Promise.all([
      db.from("jobs").select(JOB_SELECT).eq("archived", false).gte("scheduled_start", from.toISOString()).lt("scheduled_start", to.toISOString()).order("scheduled_start").order("id"),
      db.from("jobs").select(JOB_SELECT).eq("archived", false).in("status", [...OPEN_STATUSES]).is("scheduled_start", null).order("created_at", { ascending: false }).order("id").limit(UNSCHEDULED_LIMIT),
    ]);
    return [...unwrap(booked), ...unwrap(unscheduled)];
  },
  async search(term: string, limit = 20): Promise<JobOption[]> {
    let q = db.from("jobs").select("id,job_no,title").eq("archived", false).order("created_at", { ascending: false }).order("id").limit(limit);
    const t = safeTerm(term);
    if (t) q = /^\d+$/.test(t) ? q.eq("job_no", Number(t)) : q.ilike("title", `%${t}%`);
    return unwrap(await q) as JobOption[];
  },
  async option(id: string): Promise<JobOption | null> {
    return (unwrap(await db.from("jobs").select("id,job_no,title").eq("id", id).maybeSingle()) ?? null) as JobOption | null;
  },
};

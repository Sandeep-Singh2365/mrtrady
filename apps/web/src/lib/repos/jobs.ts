// Jobs repository: bounded reads for the schedule and job pickers (no whole-table downloads).
import { supabase } from "@/integrations/supabase/client";
import { JOB_SELECT, unwrap } from "@/lib/data";
import { safeTerm } from "@/lib/repos/clients";

export const OPEN_STATUSES = ["quote", "work_order", "in_progress", "completed"] as const;
export const UNSCHEDULED_LIMIT = 200;

export type JobOption = { id: string; job_no: number | null; title: string };

export const jobsRepo = {
  /** Jobs booked in [from, to) plus the newest unscheduled open jobs — everything the dispatch board shows. */
  async forSchedule(from: Date, to: Date) {
    const [booked, unscheduled] = await Promise.all([
      supabase.from("jobs").select(JOB_SELECT).eq("archived", false).gte("scheduled_start", from.toISOString()).lt("scheduled_start", to.toISOString()).order("scheduled_start").order("id"),
      supabase.from("jobs").select(JOB_SELECT).eq("archived", false).in("status", [...OPEN_STATUSES]).is("scheduled_start", null).order("created_at", { ascending: false }).order("id").limit(UNSCHEDULED_LIMIT),
    ]);
    return [...unwrap(booked), ...unwrap(unscheduled)];
  },
  async search(term: string, limit = 20): Promise<JobOption[]> {
    let q = supabase.from("jobs").select("id,job_no,title").eq("archived", false).order("created_at", { ascending: false }).order("id").limit(limit);
    const t = safeTerm(term);
    if (t) q = /^\d+$/.test(t) ? q.eq("job_no", Number(t)) : q.ilike("title", `%${t}%`);
    return unwrap(await q) as JobOption[];
  },
  async option(id: string): Promise<JobOption | null> {
    return (unwrap(await supabase.from("jobs").select("id,job_no,title").eq("id", id).maybeSingle()) ?? null) as JobOption | null;
  },
};

// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/subcontractors.ts
import { readPage } from "@mrtrady/domain/paging";
import { unwrap } from "@mrtrady/domain/results";
import type { Tables } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";
import type { SubcontractorBillRow } from "@mrtrady/domain/subcontractors";

export const subcontractorsRepo = {
  async list(from: number, to: number, status: string) {
    let q = db.from("subcontractor_bills").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(from, to);
    if (status) q = q.eq("status", status);
    const page = await readPage(q);
    const jobIds = [...new Set(page.rows.map((b) => b.job_id).filter((id): id is string => !!id))];
    const userIds = [...new Set(page.rows.map((b) => b.user_id).filter((id): id is string => !!id))];
    const [jobRows, userRows] = await Promise.all([
      jobIds.length ? db.from("jobs").select("id,job_no,title").in("id", jobIds) : Promise.resolve({ data: [], error: null }),
      userIds.length ? db.from("profiles").select("id,full_name").in("id", userIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (jobRows.error) throw new Error(jobRows.error.message);
    if (userRows.error) throw new Error(userRows.error.message);
    const jobs = new Map(jobRows.data.map((j) => [j.id, j] as const));
    const users = new Map(userRows.data.map((u) => [u.id, u] as const));
    return { rows: page.rows.map((b) => ({ ...b, jobs: b.job_id ? jobs.get(b.job_id) ?? null : null, profiles: b.user_id ? users.get(b.user_id) ?? null : null })) as SubcontractorBillRow[], total: page.total };
  },
  async openJobs() {
    return unwrap(await db.from("jobs").select("id,job_no,title").in("status", ["work_order", "in_progress", "completed"]).order("created_at", { ascending: false }).order("id").limit(200));
  },
  async submit(values: { job_id: string; description: string; hours: number; amount: number }) {
    const { error } = await db.from("subcontractor_bills").insert(values);
    if (error) throw new Error(error.message);
  },
};

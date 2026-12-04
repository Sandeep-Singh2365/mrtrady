// Job services & pricing: atomic job creation with services, and job-level discount/deposit.
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/jobServices.ts
import { unwrap } from "@mrtrady/domain/results";
import { z } from "zod";
import { db } from "../../data-access/request-db";
import type { ServiceLine, NewJobPayload } from "@mrtrady/domain/jobServices";
import { jobPayload } from "@mrtrady/domain/jobServices";

export const jobServicesRepo = {
  async createJob(job: NewJobPayload, lines: ServiceLine[], internalNote: string) {
    const j = jobPayload.parse(job);
    if (j.discount_type === "percent" && j.discount_value > 100) throw new Error("Percentage discount can't be more than 100%");
    const id = unwrap(await db.rpc("create_job_with_services", { _job: j, _lines: lines, _internal_note: internalNote }));
    return { id: id as string };
  },
  updatePricing: async (id: string, patch: { discount_type?: string; discount_value?: number; deposit_amount?: number; deposit_method?: string | null; customer_notes?: string | null }) =>
    await db.from("jobs").update(patch).eq("id", id),
  taxRate: async () => Number((await db.from("business_settings").select("tax_rate").limit(1).maybeSingle()).data?.tax_rate ?? 10),
};

// Job services & pricing: atomic job creation with services, and job-level discount/deposit.
import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";
import { z } from "zod";

export type ServiceLine = { item_id?: string | null; description: string; qty: number; unit_price: number; cost_price?: number };

const jobPayload = z.object({
  client_id: z.string().min(1, "Pick a client"),
  site_id: z.string().optional().nullable(),
  title: z.string().trim().min(1, "Add a job title").max(200),
  description: z.string().max(5000).optional(),
  status: z.enum(["quote", "work_order"]),
  assigned_to: z.string().optional(),
  scheduled_start: z.string().nullable().optional(),
  scheduled_end: z.string().nullable().optional(),
  discount_type: z.enum(["amount", "percent"]),
  discount_value: z.number().min(0),
  deposit_amount: z.number().min(0),
  deposit_method: z.string().max(40).optional(),
  customer_notes: z.string().max(5000).optional(),
  form_ids: z.array(z.string().uuid()).max(30).optional(),
  tags: z.array(z.string().max(60)).max(30).optional(),
});
export type NewJobPayload = z.input<typeof jobPayload>;

export const jobServicesRepo = {
  async createJob(job: NewJobPayload, lines: ServiceLine[], internalNote: string) {
    const j = jobPayload.parse(job);
    if (j.discount_type === "percent" && j.discount_value > 100) throw new Error("Percentage discount can't be more than 100%");
    const id = unwrap(await supabase.rpc("create_job_with_services", { _job: j, _lines: lines, _internal_note: internalNote }));
    return { id: id as string };
  },
  updatePricing: (id: string, patch: { discount_type?: string; discount_value?: number; deposit_amount?: number; deposit_method?: string | null; customer_notes?: string | null }) =>
    supabase.from("jobs").update(patch).eq("id", id),
  taxRate: async () => Number((await supabase.from("business_settings").select("tax_rate").limit(1).maybeSingle()).data?.tax_rate ?? 10),
};

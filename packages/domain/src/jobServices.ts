// Shared jobServices types and rules (API repository + web app).
import { unwrap } from "./results";
import { z } from "zod";

export const jobPayload = z.object({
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
export type ServiceLine = { item_id?: string | null; description: string; qty: number; unit_price: number; cost_price?: number };
export type NewJobPayload = z.input<typeof jobPayload>;

/**
 * DTO schemas for create/edit payloads at the UI → repository boundary.
 * Empty strings become null, ids must be UUIDs, money is non-negative; failures carry
 * field-level messages people can act on.
 */
import { z } from "zod";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
export const optText = z.preprocess(blank, z.string().trim().max(5000).nullable().optional());
/** Any Postgres uuid (8-4-4-4-12 hex). Zod's .uuid() also demands RFC variant bits, which rejects valid seeded ids. */
export const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
export const optId = z.preprocess(blank, z.string().regex(UUID_RE, "Pick a valid record").nullable().optional());
export const reqId = (label: string) => z.string({ error: `Choose a ${label}` }).regex(UUID_RE, `Choose a ${label}`);
export const money = z.coerce.number({ error: "Enter an amount" }).min(0, "Amount can't be negative");
const optDate = z.preprocess(blank, z.string().nullable().optional());

export const jobInput = z.object({
  title: z.string().trim().min(1, "Give the job a title").max(300),
  client_id: optId,
  site_id: optId,
  description: optText,
  scheduled_start: optDate,
  scheduled_end: optDate,
  assigned_to: optId,
  division_id: optId,
}).passthrough();

export const clientInput = z.object({
  name: z.string().trim().min(1, "Enter the client's name").max(300),
  email: z.preprocess(blank, z.string().trim().email("Enter a valid email").nullable().optional()),
  phone: optText,
  contact_name: optText,
  billing_address: optText,
  notes: optText,
}).passthrough();

export const docInput = z.object({
  client_id: reqId("client"),
  job_id: optId,
  division_id: optId,
  title: optText,
  notes: optText,
}).passthrough();

export const itemInput = z.object({
  name: z.string().trim().min(1, "Enter a name").max(300),
  unit_price: money.optional(),
  cost: money.optional(),
}).passthrough();

export const requestInput = z.object({
  client_name: z.string().trim().min(1, "Enter a name"),
  email: z.preprocess(blank, z.string().trim().email("Enter a valid email").nullable().optional()),
  phone: optText,
  details: optText,
}).passthrough();

/** Parses or throws an Error whose message is the first field problem. */
export function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? "Check the form");
  return r.data;
}

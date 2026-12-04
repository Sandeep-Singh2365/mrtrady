/** Reads and multi-column commands for setup, staff, customise and document detail screens. */
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/settingsAdmin.ts
import type { Database } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";

type OrgRole = Database["public"]["Enums"] extends { org_role: infer R } ? R : string;

export const setupRepo = {
  queues: async () => await db.from("job_queues").select("*").order("sort"),
  jobTemplates: async () => await db.from("job_templates").select("*").order("name"),
  firstSite: async (clientId: string) => await db.from("client_sites").select("id").eq("client_id", clientId).limit(1),
};

export const staffRepo = {
  permissions: async () => await db.from("staff_permissions").select("*"),
  pendingInvites: async (orgId: string) => await db.from("invitations").select("*").eq("org_id", orgId).is("accepted_at", null).order("created_at", { ascending: false }),
  setMemberRole: async (orgId: string, userId: string, patch: { role: OrgRole; custom_role_id: string | null }) =>
    await db.from("organization_members").update(patch as never).eq("org_id", orgId).eq("user_id", userId),
  setWorkMode: async (orgId: string, userId: string, mode: "office" | "field" | "both" | null) =>
    await db.from("organization_members").update({ work_mode: mode }).eq("org_id", orgId).eq("user_id", userId),
  removeMember: async (orgId: string, userId: string) => await db.from("organization_members").delete().eq("org_id", orgId).eq("user_id", userId),
  invite: async (row: Database["public"]["Tables"]["invitations"]["Insert"]) => await db.from("invitations").insert(row).select("token").single(),
};

export const customiseRepo = {
  orgList: async (kind: string) => await db.from("org_lists").select("*").eq("kind", kind).order("sort"),
  fieldDefs: async () => await db.from("custom_field_defs").select("*").order("entity").order("sort"),
  permissionAdmin: async () => await Promise.all([db.from("role_permissions").select("*"), db.from("member_permission_overrides").select("*")]),
  docTemplates: async () => await db.from("doc_templates").select("*").order("kind"),
  messageTemplates: async () => await db.from("message_templates").select("*").order("name"),
};

export const documentDetailRepo = {
  quote: async (id: string) => await db.from("quotes").select("*, clients(*), quote_lines(*)").eq("id", id).single(),
  invoice: async (id: string) => await db.from("invoices").select("*, clients(*), invoice_lines(*), payments(*), credit_notes(*)").eq("id", id).single(),
  jobContext: async (jobId: string) => await db.from("jobs").select("job_no, title, description, client_sites(label, address)").eq("id", jobId).single(),
  division: async (id: string) => await db.from("divisions").select("name, abn, phone, email, logo_url, brand_color, payment_details").eq("id", id).single(),
  markJobPaid: async (jobId: string) => await db.from("jobs").update({ status: "paid" }).eq("id", jobId).in("status", ["work_order", "in_progress", "completed", "invoiced"]),
};

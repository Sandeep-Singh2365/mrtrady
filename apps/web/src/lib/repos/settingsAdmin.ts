/** Reads and multi-column commands for setup, staff, customise and document detail screens. */
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@mrtrady/domain/database.types";

type OrgRole = Database["public"]["Enums"] extends { org_role: infer R } ? R : string;

export const setupRepo = {
  queues: () => supabase.from("job_queues").select("*").order("sort"),
  jobTemplates: () => supabase.from("job_templates").select("*").order("name"),
  firstSite: (clientId: string) => supabase.from("client_sites").select("id").eq("client_id", clientId).limit(1),
};

export const staffRepo = {
  permissions: () => supabase.from("staff_permissions").select("*"),
  pendingInvites: (orgId: string) => supabase.from("invitations").select("*").eq("org_id", orgId).is("accepted_at", null).order("created_at", { ascending: false }),
  setMemberRole: (orgId: string, userId: string, patch: { role: OrgRole; custom_role_id: string | null }) =>
    supabase.from("organization_members").update(patch as never).eq("org_id", orgId).eq("user_id", userId),
  setWorkMode: (orgId: string, userId: string, mode: "office" | "field" | "both" | null) =>
    supabase.from("organization_members").update({ work_mode: mode }).eq("org_id", orgId).eq("user_id", userId),
  removeMember: (orgId: string, userId: string) => supabase.from("organization_members").delete().eq("org_id", orgId).eq("user_id", userId),
  invite: (row: Database["public"]["Tables"]["invitations"]["Insert"]) => supabase.from("invitations").insert(row).select("token").single(),
};

export const customiseRepo = {
  orgList: (kind: string) => supabase.from("org_lists").select("*").eq("kind", kind).order("sort"),
  fieldDefs: () => supabase.from("custom_field_defs").select("*").order("entity").order("sort"),
  permissionAdmin: () => Promise.all([supabase.from("role_permissions").select("*"), supabase.from("member_permission_overrides").select("*")]),
  docTemplates: () => supabase.from("doc_templates").select("*").order("kind"),
  messageTemplates: () => supabase.from("message_templates").select("*").order("name"),
};

export const documentDetailRepo = {
  quote: (id: string) => supabase.from("quotes").select("*, clients(*), quote_lines(*)").eq("id", id).single(),
  invoice: (id: string) => supabase.from("invoices").select("*, clients(*), invoice_lines(*), payments(*), credit_notes(*)").eq("id", id).single(),
  jobContext: (jobId: string) => supabase.from("jobs").select("job_no, title, description, client_sites(label, address)").eq("id", jobId).single(),
  division: (id: string) => supabase.from("divisions").select("name, abn, phone, email, logo_url, brand_color, payment_details").eq("id", id).single(),
  markJobPaid: (jobId: string) => supabase.from("jobs").update({ status: "paid" }).eq("id", jobId).in("status", ["work_order", "in_progress", "completed", "invoiced"]),
};

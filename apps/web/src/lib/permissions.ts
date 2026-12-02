// Editable rights per role, with per-person overrides. Owner/admin always have every right.
// Custom roles are stored as role "custom:<id>" in role_permissions and fall back to their base role.
export type BuiltInRole = "owner" | "admin" | "office" | "staff" | "subcontractor";
export type PermRole = BuiltInRole | `custom:${string}`;

export const PERM_GROUPS = ["Money", "Jobs & schedule", "Clients & sales", "Team", "Stock", "Business"] as const;
export const PERMS = [
  { key: "see_prices", label: "See prices and costs", group: "Money" },
  { key: "see_costs", label: "See cost price and profit", group: "Money" },
  { key: "edit_quotes", label: "Create and edit quotes", group: "Clients & sales" },
  { key: "approve_quotes", label: "Mark quotes accepted / declined", group: "Clients & sales" },
  { key: "edit_invoices", label: "Create and edit invoices", group: "Money" },
  { key: "take_payments", label: "Take payments / use card terminal", group: "Money" },
  { key: "refunds", label: "Refunds and credit notes", group: "Money" },
  { key: "accounting", label: "Use accounting, tax and payroll", group: "Money" },
  { key: "see_all_jobs", label: "See other people's jobs", group: "Jobs & schedule" },
  { key: "create_jobs", label: "Create jobs", group: "Jobs & schedule" },
  { key: "schedule", label: "Schedule and dispatch jobs", group: "Jobs & schedule" },
  { key: "complete_jobs", label: "Mark jobs complete", group: "Jobs & schedule" },
  { key: "manage_safety", label: "Manage safety forms and sign-offs", group: "Jobs & schedule" },
  { key: "manage_projects", label: "Manage projects and Gantt", group: "Jobs & schedule" },
  { key: "manage_clients", label: "Add and edit clients", group: "Clients & sales" },
  { key: "see_client_contacts", label: "See client phone and email", group: "Clients & sales" },
  { key: "send_messages", label: "Send emails and texts to clients", group: "Clients & sales" },
  { key: "manage_campaigns", label: "Run marketing campaigns", group: "Clients & sales" },
  { key: "approve_timesheets", label: "Approve timesheets", group: "Team" },
  { key: "see_team_locations", label: "See team on the map", group: "Team" },
  { key: "manage_staff", label: "Invite and edit staff", group: "Team" },
  { key: "manage_stock", label: "Manage stock and purchase orders", group: "Stock" },
  { key: "edit_price_book", label: "Edit price list and price book", group: "Stock" },
  { key: "manage_tools", label: "Manage tools and plant", group: "Stock" },
  { key: "view_reports", label: "View reports", group: "Business" },
  { key: "export_data", label: "Export data and reports", group: "Business" },
  { key: "delete_records", label: "Delete records", group: "Business" },
  { key: "edit_settings", label: "Change business settings", group: "Business" },
  { key: "manage_integrations", label: "Connect integrations", group: "Business" },
  { key: "view_activity", label: "View the activity log", group: "Business" },
] as const;
export type PermKey = (typeof PERMS)[number]["key"];

const OFFICE_DEFAULT: PermKey[] = PERMS.map((p) => p.key).filter((k) => !["manage_staff", "edit_settings", "manage_integrations"].includes(k));
const DEFAULTS: Record<"office" | "staff" | "subcontractor", PermKey[]> = {
  office: OFFICE_DEFAULT,
  staff: ["see_prices", "take_payments", "manage_clients", "complete_jobs", "see_client_contacts", "create_jobs"],
  subcontractor: ["complete_jobs"],
};

const isCustom = (r: PermRole): r is `custom:${string}` => r.startsWith("custom:");

export function defaultAllowed(role: PermRole, perm: PermKey, baseRole: "office" | "staff" = "staff"): boolean {
  if (role === "owner" || role === "admin") return true;
  if (isCustom(role)) return DEFAULTS[baseRole].includes(perm);
  return DEFAULTS[role].includes(perm);
}

/** Final answer: owner/admin always yes; then person override; then role setting; then the role's default. */
export function resolvePerm(
  role: PermRole | null,
  perm: PermKey,
  roleRows: { role: string; perm: string; allowed: boolean }[] = [],
  overrides: { perm: string; allowed: boolean }[] = [],
  baseRole: "office" | "staff" = "staff",
) {
  if (!role) return false;
  if (role === "owner" || role === "admin") return true;
  const o = overrides.find((x) => x.perm === perm);
  if (o) return o.allowed;
  const r = roleRows.find((x) => x.role === role && x.perm === perm);
  if (r) return r.allowed;
  return defaultAllowed(role, perm, baseRole);
}

// Who the signed-in person is in the active business (shared by the API and the web app).

export type OrgRole = "owner" | "admin" | "office" | "staff";
export type OrgSummary = { id: string; name: string; role: OrgRole; support: boolean };

export type Me = {
  id: string;
  email: string | null;
  full_name: string;
  /** Role in the active business, e.g. ["owner"]. */
  roles: string[];
  role: OrgRole | null;
  isOwner: boolean;
  isAdmin: boolean;
  isOffice: boolean;
  isSub: boolean;
  isPlatformAdmin: boolean;
  orgId: string | null;
  orgName: string | null;
  orgSlug: string | null;
  orgs: OrgSummary[];
  writable: boolean;
  /** Custom role id in the active business, if one is assigned. */
  customRoleId: string | null;
  customRoleBase: "office" | "staff" | null;
  /** Modes the owner allows this member to use. */
  workMode: "office" | "field" | "both";
};

/** Owner-set mode wins; otherwise office roles get both modes and field staff get Field only (ServiceM8 default). */
export function resolveWorkMode(role: string | null, set: string | null): "office" | "field" | "both" {
  if (set === "office" || set === "field" || set === "both") return set;
  return role === "owner" || role === "admin" || role === "office" ? "both" : "field";
}

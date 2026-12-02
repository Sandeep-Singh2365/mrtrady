import { keys } from "@/lib/queryKeys";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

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

export function useMe() {
  return useQuery({
    queryKey: [keys.me],
    queryFn: async (): Promise<Me | null> => {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user) return null;
      const [{ data: profile }, { data: members }, { data: pa }, { data: cur }] = await Promise.all([
        supabase.from("profiles").select("full_name,email,subcontractor").eq("id", user.id).maybeSingle(),
        supabase.from("organization_members").select("org_id,role,support,custom_role_id,work_mode,organizations(name,slug),custom_roles(base_role)").eq("user_id", user.id).eq("active", true),
        supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
        supabase.rpc("current_org_id"),
      ]);
      const orgs: OrgSummary[] = (members ?? []).map((m) => ({
        id: m.org_id,
        name: (m.organizations as { name: string } | null)?.name ?? "Business",
        role: m.role as OrgRole,
        support: m.support,
      }));
      const active = orgs.find((o) => o.id === cur) ?? null;
      const mem = (members ?? []).find((m) => m.org_id === cur);
      const customRoleId = (mem?.custom_role_id as string | null) ?? null;
      const customRoleBase = ((mem?.custom_roles as { base_role: string } | null)?.base_role ?? null) as "office" | "staff" | null;
      const role = active?.role ?? null;
      const office = role === "owner" || role === "admin" || role === "office";
      let writable = true;
      if (active) writable = !!(await supabase.rpc("org_writable", { _org: active.id })).data;
      return {
        id: user.id,
        email: user.email ?? null,
        full_name: profile?.full_name || user.email || "",
        roles: role ? [role] : [],
        role,
        isOwner: role === "owner",
        isAdmin: role === "owner" || role === "admin",
        isOffice: office,
        isSub: !!profile?.subcontractor && !office,
        isPlatformAdmin: !!pa,
        orgId: active?.id ?? null,
        orgName: active?.name ?? null,
        orgSlug: ((members ?? []).find((m) => m.org_id === cur)?.organizations as { slug?: string | null } | null)?.slug ?? null,
        orgs,
        writable,
        customRoleId,
        customRoleBase,
        workMode: resolveWorkMode(role, (mem as { work_mode?: string | null } | undefined)?.work_mode ?? null),
      };
    },
  });
}

export async function switchOrg(orgId: string) {
  const { error } = await supabase.rpc("switch_organization", { _org: orgId });
  if (error) throw new Error(error.message);
}

/** Owner-set mode wins; otherwise office roles get both modes and field staff get Field only (ServiceM8 default). */
export function resolveWorkMode(role: string | null, set: string | null): "office" | "field" | "both" {
  if (set === "office" || set === "field" || set === "both") return set;
  return role === "owner" || role === "admin" || role === "office" ? "both" : "field";
}

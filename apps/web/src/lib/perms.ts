import { keys } from "@/lib/queryKeys";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "./auth";
import { resolvePerm, type PermKey, type PermRole } from "./permissions";

/** can("see_prices") for the signed-in person in the active business (custom role aware). */
export function usePerms() {
  const { data: me } = useMe();
  const { data } = useQuery({
    queryKey: [keys.perms, me?.orgId, me?.id],
    enabled: !!me?.orgId,
    queryFn: async () => {
      const [r, o] = await Promise.all([
        supabase.from("role_permissions").select("role,perm,allowed"),
        supabase.from("member_permission_overrides").select("perm,allowed").eq("user_id", me!.id),
      ]);
      return { roles: r.data ?? [], overrides: o.data ?? [] };
    },
  });
  const role: PermRole | null =
    me?.role === "owner" || me?.role === "admin" ? me.role
    : me?.customRoleId ? (`custom:${me.customRoleId}` as const)
    : me?.isSub ? "subcontractor"
    : (me?.role ?? null);
  const base = me?.customRoleBase ?? (me?.role === "office" ? "office" : "staff");
  return { can: (p: PermKey) => resolvePerm(role, p, data?.roles, data?.overrides, base), role };
}

/** An editable list for the active business (job types, lead sources, holidays...). */
export const useOrgList = (kind: string) =>
  useQuery({
    queryKey: [keys.orgLists, kind],
    queryFn: async () => (await supabase.from("org_lists").select("*").eq("kind", kind).eq("active", true).order("sort")).data ?? [],
  });

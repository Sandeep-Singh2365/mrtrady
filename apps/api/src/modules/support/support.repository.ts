// Owner-consented support access. Grants are time-limited and logged in SQL (set_support_access).
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/support.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const supportRepo = {
  async until(): Promise<{ until: string | null; isOwner: boolean }> {
    const org = unwrap(await db.rpc("current_org_id")) as string | null;
    if (!org) return { until: null, isOwner: false };
    const [o, role] = await Promise.all([
      db.from("organizations").select("support_access_until").eq("id", org).maybeSingle(),
      db.rpc("org_role", { _org: org }),
    ]);
    return { until: (unwrap(o) as { support_access_until: string | null } | null)?.support_access_until ?? null, isOwner: role.data === "owner" };
  },
  set: async (hours: number) => unwrap(await db.rpc("set_support_access", { _hours: hours })) as string | null,
  /** Platform: which businesses currently allow support in (business ids only, no client data). */
  grants: async () => unwrap(await db.from("organizations").select("id,support_access_until").gt("support_access_until", new Date().toISOString())) as { id: string; support_access_until: string }[],
};

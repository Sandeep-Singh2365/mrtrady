// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/notifications.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const notificationsRepo = {
  latest: async () => unwrap(await db.from("notifications").select("*").order("created_at", { ascending: false }).limit(30)),
  announcements: async () => unwrap(await db.from("announcements").select("id,title,body").eq("active", true).order("created_at", { ascending: false }).limit(1)),
  async markRead(ids: string[]) { if (ids.length) unwrap(await db.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids)); },
  async stopSupportAccess(orgId: string) { unwrap(await db.rpc("platform_support_access", { _org: orgId, _on: false })); },
};

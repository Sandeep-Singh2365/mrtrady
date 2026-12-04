/** Platform owner tools — all writes go through platform_* security-definer functions or admin-only tables. */
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/platform.ts
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";

export const platformRepo = {
  overview: async () => await db.rpc("platform_overview"),
  demoIds: async () => await db.rpc("platform_demo_ids"),
  plans: async () => await db.from("plans").select("*").order("sort"),
  coupons: async () => await db.from("coupons").select("*").order("created_at", { ascending: false }),
  announcements: async () => await db.from("announcements").select("*").order("created_at", { ascending: false }),
  updateOrg: async (org: string, p: Record<string, unknown>) => await db.rpc("platform_update_org", { _org: org, ...p }),
  supportAccess: async (org: string) => await db.rpc("platform_support_access", { _org: org, _on: true }),
  addCoupon: async (coupon: TablesInsert<"coupons">) => await db.from("coupons").insert(coupon),
  toggleCoupon: async (code: string, active: boolean) => await db.from("coupons").update({ active: active }).eq("code", code),
  addAnnouncement: async (a: TablesInsert<"announcements">) => await db.from("announcements").insert(a),
  toggleAnnouncement: async (id: string, active: boolean) => await db.from("announcements").update({ active: active }).eq("id", id),
};

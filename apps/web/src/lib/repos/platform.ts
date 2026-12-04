/** Platform owner tools — all writes go through platform_* security-definer functions or admin-only tables. */
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";

export const platformRepo = {
  overview: () => supabase.rpc("platform_overview"),
  demoIds: () => supabase.rpc("platform_demo_ids"),
  plans: () => supabase.from("plans").select("*").order("sort"),
  coupons: () => supabase.from("coupons").select("*").order("created_at", { ascending: false }),
  announcements: () => supabase.from("announcements").select("*").order("created_at", { ascending: false }),
  updateOrg: (org: string, p: Record<string, unknown>) => supabase.rpc("platform_update_org", { _org: org, ...p }),
  supportAccess: (org: string) => supabase.rpc("platform_support_access", { _org: org, _on: true }),
  addCoupon: (coupon: TablesInsert<"coupons">) => supabase.from("coupons").insert(coupon),
  toggleCoupon: (code: string, active: boolean) => supabase.from("coupons").update({ active: active }).eq("code", code),
  addAnnouncement: (a: TablesInsert<"announcements">) => supabase.from("announcements").insert(a),
  toggleAnnouncement: (id: string, active: boolean) => supabase.from("announcements").update({ active: active }).eq("id", id),
};

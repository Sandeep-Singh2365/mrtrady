import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";
import type { Tables, TablesUpdate } from "@mrtrady/domain/database.types";

export const plansRepo = {
  save: async (id: string, patch: TablesUpdate<"plans">) => unwrap(await supabase.from("plans").update(patch).eq("id", id)),
  async toggleFeature(planId: string, featureKey: string, enabled: boolean) {
    const r = enabled ? await supabase.from("plan_features").delete().eq("plan_id", planId).eq("feature_key", featureKey) : await supabase.from("plan_features").insert({ plan_id: planId, feature_key: featureKey });
    if (r.error) throw new Error(r.error.message);
  },
  create: async (id: string, name: string, sort: number) => unwrap(await supabase.from("plans").insert({ id, name, monthly_price: 0, yearly_price: 0, included_seats: 1, extra_seat_price: 15, sort })),
  async remove(plan: Tables<"plans">) {
    const { count, error } = await supabase.from("subscriptions").select("org_id", { count: "exact", head: true }).eq("plan_id", plan.id);
    if (error) throw new Error(error.message);
    if (count) throw new Error(`${count} businesses are on ${plan.name}. Hide it instead, or move them first.`);
    unwrap(await supabase.from("plans").delete().eq("id", plan.id));
  },
  overrides: async (orgId: string) => unwrap(await supabase.from("org_feature_overrides").select("*").eq("org_id", orgId)),
  async setOverride(orgId: string, featureKey: string, value: string) {
    const r = value === "" ? await supabase.from("org_feature_overrides").delete().eq("org_id", orgId).eq("feature_key", featureKey) : await supabase.from("org_feature_overrides").upsert({ org_id: orgId, feature_key: featureKey, enabled: value === "on" });
    if (r.error) throw new Error(r.error.message);
  },
  company: async () => (await supabase.from("platform_settings").select("*").maybeSingle()).data,
  saveCompany: async (patch: Record<string, string | null>) => unwrap(await supabase.from("platform_settings").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", true)),
};

/** Public pricing page plans (read-only). */
export const publicPlansRepo = {
  list: async () => unwrap(await supabase.from("plans").select("*").order("sort")),
};

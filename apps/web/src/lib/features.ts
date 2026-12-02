import { keys } from "@/lib/queryKeys";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "./auth";
import { cheapestPlanWith, featureForPath, type FeatureRow } from "./entitlements";

/** Plan catalogue (public): plans, features and which plan has which feature. */
export function useCatalog() {
  return useQuery({
    queryKey: [keys.catalogPlans],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [p, f, pf] = await Promise.all([
        supabase.from("plans").select("*").order("sort"),
        supabase.from("features").select("key,name,description,routes,sort").order("sort"),
        supabase.from("plan_features").select("plan_id,feature_key"),
      ]);
      return { plans: p.data ?? [], features: (f.data ?? []) as (FeatureRow & { description: string | null; sort: number })[], planFeatures: pf.data ?? [] };
    },
  });
}

/** Features the active business can use. The database enforces the same rule on writes. */
export function useFeatures() {
  const { data: me } = useMe();
  const { data: cat } = useCatalog();
  const { data: mine, isLoading } = useQuery({
    queryKey: [keys.myFeatures, me?.orgId],
    enabled: !!me?.orgId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_features");
      if (error) throw error;
      return new Set(((data ?? []) as unknown as (string | { my_features: string })[]).map((x) => (typeof x === "string" ? x : x.my_features)));
    },
  });
  const features = cat?.features ?? [];
  const has = (key: string) => (isLoading || !mine ? true : mine.has(key));
  const lockedPath = (path: string) => {
    const k = featureForPath(path, features);
    return k && !has(k) ? k : null;
  };
  const upgradeTo = (key: string) => (cat ? cheapestPlanWith(key, cat.plans, cat.planFeatures) : null);
  const nameOf = (key: string) => features.find((f) => f.key === key)?.name ?? key;
  return { has, lockedPath, upgradeTo, nameOf, ready: !!mine, features };
}

import { keys } from "@/lib/queryKeys";
import { useQuery } from "@/lib/query";
import { workspaceRepo } from "@/lib/repos/workspace";
import { useMe } from "./auth";
import { cheapestPlanWith, featureForPath, type FeatureRow } from "./entitlements";

/** Plan catalogue (public): plans, features and which plan has which feature. */
export function useCatalog() {
  return useQuery({
    queryKey: [keys.catalogPlans],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const c = await workspaceRepo.catalog();
      return { plans: c.plans, features: c.features as (FeatureRow & { description: string | null; sort: number })[], planFeatures: c.planFeatures };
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
    queryFn: async () => new Set(await workspaceRepo.myFeatures()),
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

import { keys } from "@/lib/queryKeys";
import { useQuery } from "@/lib/query";
import type { Me } from "@mrtrady/domain/workspace";
import { workspaceRepo } from "@/lib/repos/workspace";

export type { Me, OrgRole, OrgSummary } from "@mrtrady/domain/workspace";
export { resolveWorkMode } from "@mrtrady/domain/workspace";

export function useMe() {
  return useQuery({
    queryKey: [keys.me],
    queryFn: (): Promise<Me | null> => workspaceRepo.me(),
  });
}

export async function switchOrg(orgId: string) {
  await workspaceRepo.switchOrg(orgId);
}

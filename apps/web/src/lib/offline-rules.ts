export type OutboxScope = { userId: string; orgId: string };

export function canReplay(scope: OutboxScope | null, operation: { userId?: string; orgId?: string }) {
  return !!scope && scope.userId === operation.userId && scope.orgId === operation.orgId;
}

export function stableInsertValues(values: Record<string, unknown>, id: string, orgId: string) {
  return { ...values, id: values["id"] ?? id, org_id: orgId };
}
export type SyncStatus = "synced" | "offline" | "syncing" | "pending" | "problem";

/** What the sync indicator shows. Failed items win over "pending" so problems are never hidden. */
export function syncStatus(s: { online: boolean; pending: number; failed: number; syncing: boolean }): SyncStatus {
  if (!s.online) return "offline";
  if (s.syncing) return "syncing";
  if (s.failed > 0) return "problem";
  if (s.pending > 0) return "pending";
  return "synced";
}

/** A queued edit conflicts when the server copy changed after the version the phone based its edit on. */
export function isConflict(serverUpdatedAt: string | null | undefined, baseUpdatedAt: string | null | undefined) {
  if (!serverUpdatedAt || !baseUpdatedAt) return false;
  return new Date(serverUpdatedAt).getTime() > new Date(baseUpdatedAt).getTime();
}

// Read-through cache for field screens: the last good copy of a job (and its checklists) is kept on the
// device, scoped to the signed-in user and business, so it still opens with no signal.
import { get, set } from "idb-keyval";

const PREFIX = "mr-trady-cache:";

export async function cachedRead<T>(scope: { userId?: string | undefined; orgId?: string | null | undefined } | null | undefined, key: unknown[], fetcher: () => Promise<T>): Promise<T> {
  const k = scope?.userId && scope.orgId ? `${PREFIX}${scope.userId}:${scope.orgId}:${JSON.stringify(key)}` : null;
  try {
    const fresh = await fetcher();
    if (k) void set(k, fresh).catch(() => {});
    return fresh;
  } catch (e) {
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    const network = /fetch|network|offline|Failed to/i.test((e as Error).message ?? "");
    if (k && (offline || network)) {
      const saved = await get<T>(k).catch(() => undefined);
      if (saved !== undefined) return saved;
    }
    throw e;
  }
}

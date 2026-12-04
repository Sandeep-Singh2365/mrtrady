// Status changes for any record go through the API (apps/api/src/modules/status) so the allowed-moves table is
// never bypassed by a screen.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/status/status.repository";
import type { DocKind } from "@mrtrady/domain/stateMachines";
import { StatusError } from "@mrtrady/domain/statusGuard";

export { StatusError };
const api = remote<typeof Server.statusRepo>("status");

/** Move a record to a new status (plus extra fields) only if the move is allowed. */
export async function moveStatus(kind: DocKind, id: string, from: string, to: string, extra: Record<string, unknown> = {}) {
  try {
    await api.move(kind, id, from, to, extra);
  } catch (e) {
    if ((e as Error).name === "StatusError") throw new StatusError((e as Error).message);
    throw e;
  }
}

// Status changes for any record go through here so the allowed-moves table is never bypassed.
import { canTransition, type DocKind } from "@mrtrady/domain/stateMachines";
import { STATUS_TABLE, StatusError } from "@mrtrady/domain/statusGuard";
import { db } from "../../data-access/request-db";

export const statusRepo = {
  /** Move a record to a new status (plus extra fields) only if the move is allowed. */
  async move(kind: DocKind, id: string, from: string, to: string, extra: Record<string, unknown> = {}) {
    if (!canTransition(kind, from, to)) throw new StatusError(`Can't change from ${from.replace("_", " ")} to ${to.replace("_", " ")}`);
    // eq("status", from) makes the update a compare-and-set: a stale screen can't overwrite someone else's change.
    const { data, error } = await db.from(STATUS_TABLE[kind]).update({ ...extra, status: to } as never).eq("id", id).eq("status", from as never).select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new StatusError("Someone else changed this record — refresh and try again");
  },
};

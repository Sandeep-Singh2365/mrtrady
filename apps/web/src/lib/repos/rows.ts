/**
 * Generic single-table commands (update/delete by id, insert) used by settings-style screens.
 * Runs on the API (apps/api/src/modules/rows/rows.repository.ts); row-level security is the security boundary.
 */
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/rows/rows.repository";
import type { Database, TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";

type Table = keyof Database["public"]["Tables"];
const api = remote<typeof Server.rowsRepo>("rows");

export function rows<T extends Table>(name: T) {
  return {
    update: (id: string | number, patch: TablesUpdate<T>) => api.update(name, id, patch),
    updateWhere: (col: string, value: unknown, patch: TablesUpdate<T>) => api.updateWhere(name, col, value, patch),
    remove: (id: string | number) => api.remove(name, id),
    insert: (row: TablesInsert<T> | TablesInsert<T>[]) => api.insert(name, row),
    insertReturningId: (row: TablesInsert<T>) => api.insertReturningId(name, row),
    upsert: (row: TablesInsert<T>) => api.upsert(name, row),
  };
}

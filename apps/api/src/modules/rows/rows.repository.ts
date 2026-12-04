// Generic single-table commands (update/delete by id, insert) used by settings-style screens.
// Row-level security is the security boundary; the table must be a plain public table name.
import type { Database, TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";

type Table = keyof Database["public"]["Tables"];
type Result = PromiseLike<{ error: { message: string } | null }>;
const t = (name: Table) => {
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(name)) throw new Error("Unknown table");
  return db.from(name) as unknown as {
    update: (p: unknown) => { eq: (c: string, v: unknown) => Result & { eq: (c: string, v: unknown) => Result } };
    delete: () => { eq: (c: string, v: unknown) => Result & { eq: (c: string, v: unknown) => Result } };
    insert: (r: unknown) => Result & { select: (c: string) => { single: () => PromiseLike<{ data: { id: string } | null; error: { message: string } | null }> } };
    upsert: (r: unknown) => Result;
  };
};
const column = (c: string) => { if (!/^[a-z][a-z0-9_]{0,62}$/.test(c)) throw new Error("Unknown column"); return c; };

export const rowsRepo = {
  update: <T extends Table>(name: T, id: string | number, patch: TablesUpdate<T>) => t(name).update(patch).eq("id", id),
  updateWhere: <T extends Table>(name: T, col: string, value: unknown, patch: TablesUpdate<T>) => t(name).update(patch).eq(column(col), value),
  remove: (name: Table, id: string | number) => t(name).delete().eq("id", id),
  insert: <T extends Table>(name: T, row: TablesInsert<T> | TablesInsert<T>[]) => t(name).insert(row),
  insertReturningId: <T extends Table>(name: T, row: TablesInsert<T>) => t(name).insert(row).select("id").single(),
  upsert: <T extends Table>(name: T, row: TablesInsert<T>) => t(name).upsert(row),
};

/**
 * Generic single-table commands (update/delete by id, insert) used by settings-style
 * screens. Keeps screens free of database-client calls; RLS remains the security boundary.
 */
import { supabase } from "@/integrations/supabase/client";
import type { Database, TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";

type Table = keyof Database["public"]["Tables"];
type Result = PromiseLike<{ error: { message: string } | null }>;
// The client's generics can't follow a type parameter, so calls go through a loose handle.
const t = (name: Table) => supabase.from(name) as unknown as {
  update: (p: unknown) => { eq: (c: string, v: unknown) => Result & { eq: (c: string, v: unknown) => Result } };
  delete: () => { eq: (c: string, v: unknown) => Result & { eq: (c: string, v: unknown) => Result } };
  insert: (r: unknown) => Result & { select: (c: string) => { single: () => PromiseLike<{ data: { id: string } | null; error: { message: string } | null }> } };
  upsert: (r: unknown) => Result;
};

export function rows<T extends Table>(name: T) {
  return {
    update: (id: string | number, patch: TablesUpdate<T>) => t(name).update(patch).eq("id", id),
    updateWhere: (col: string, value: unknown, patch: TablesUpdate<T>) => t(name).update(patch).eq(col, value),
    remove: (id: string | number) => t(name).delete().eq("id", id),
    insert: (row: TablesInsert<T> | TablesInsert<T>[]) => t(name).insert(row),
    insertReturningId: (row: TablesInsert<T>) => t(name).insert(row).select("id").single(),
    upsert: (row: TablesInsert<T>) => t(name).upsert(row),
  };
}

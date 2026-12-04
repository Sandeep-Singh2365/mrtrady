// Helpers for { data, error } query results, used by the API repositories and by screens.

export function unwrap<R extends { data: unknown; error: { message: string } | null }>(
  r: R,
): NonNullable<R["data"]> {
  if (r.error) throw new Error(r.error.message);
  return r.data as NonNullable<R["data"]>;
}

/** The server returns at most 1000 rows per request; fetch page by page so long lists are complete. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, max = 20000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const r = await page(from, from + 999);
    if (r.error) throw new Error(r.error.message);
    out.push(...(r.data ?? []));
    if (!r.data || r.data.length < 1000) break;
  }
  return out;
}

/** Same as fetchAll but keeps the { data, error } shape, for use inside existing Promise.all blocks. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  try {
    return { data: await fetchAll(page), error: null };
  } catch (e) {
    return { data: null, error: { message: (e as Error).message } };
  }
}

/** Columns every job list/detail loads (client, site and assignee included). */
export const JOB_SELECT =
  "*, clients(id,name,phone,email), client_sites(id,label,address), profiles!jobs_assigned_to_fkey(id,full_name,color)";

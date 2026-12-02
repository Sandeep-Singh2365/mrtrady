export const PAGE_SIZE = 50;
export const PAGE_SIZES = [25, 50, 100, 200] as const;

/** Only the offered page sizes are allowed; anything else falls back to the default. */
export function clampPageSize(n: number) {
  return (PAGE_SIZES as readonly number[]).includes(n) ? n : PAGE_SIZE;
}

export function pageRange(page: number, size = PAGE_SIZE) {
  const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
  const from = (safePage - 1) * size;
  return { from, to: from + size - 1 };
}

/** Remove filter-language operators from free text; values remain literal search terms. */
export function searchTerm(value: string) {
  return value.replace(/[%,()"\\_*]/g, " ").trim().slice(0, 200);
}

export async function readPage<T>(query: PromiseLike<{ data: T[] | null; count: number | null; error: { message: string } | null }>) {
  const result = await query;
  if (result.error) throw new Error(result.error.message);
  return { rows: result.data ?? [], total: result.count ?? 0 };
}
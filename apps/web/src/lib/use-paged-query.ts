import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMe } from "@/lib/auth";
import { PAGE_SIZE, clampPageSize, pageRange } from "@mrtrady/domain/paging";

const sizeKey = (key: string) => `mr-trady-page-size:${key}`;
function storedSize(key: string) {
  if (typeof window === "undefined") return PAGE_SIZE;
  return clampPageSize(Number(window.localStorage.getItem(sizeKey(key))));
}

export function usePagedQuery<T>(key: string, filters: unknown, fetchPage: (from: number, to: number) => Promise<{ rows: T[]; total: number }>) {
  const { data: me } = useMe();
  const [size, setSizeState] = useState(() => storedSize(key));
  const filterKey = JSON.stringify([me?.orgId, filters, size]);
  const [state, setState] = useState({ filterKey, page: 1 });
  const page = state.filterKey === filterKey ? state.page : 1;
  const query = useQuery({
    queryKey: [key, "paged", me?.orgId, filters, page, size],
    enabled: !!me?.orgId,
    queryFn: () => {
      const { from, to } = pageRange(page, size);
      return fetchPage(from, to);
    },
  });
  const total = query.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / size));
  const setPage = (next: number) => setState({ filterKey, page: Math.max(1, Math.min(pages, next)) });
  const setSize = (n: number) => {
    const s = clampPageSize(n);
    if (typeof window !== "undefined") window.localStorage.setItem(sizeKey(key), String(s));
    setSizeState(s);
  };
  // Deleting/archiving the final row of a page must not strand the list on an empty page.
  if (query.data && page > pages) setPage(pages);
  return { ...query, rows: query.data?.rows ?? [], page, pages, total, size, setPage, setSize };
}

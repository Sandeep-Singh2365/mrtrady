import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PAGE_SIZES } from "@mrtrady/domain/paging";

/** Shows one page of a long list at a time so big lists stay fast to draw. Resets to page 1 when the list changes size. */
export function usePage<T>(rows: T[], initial = 50) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(initial);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  useEffect(() => { if (page > pages) setPage(1); }, [pages, page]);
  const p = Math.min(page, pages);
  return { rows: rows.slice((p - 1) * size, p * size), page: p, pages, total: rows.length, setPage, size, setSize: (n: number) => { setSize(n); setPage(1); } };
}

export function Pager({ page, pages, total, size, setPage, setSize }: { page: number; pages: number; total: number; size: number; setPage: (n: number) => void; setSize?: (n: number) => void }) {
  if (total === 0) return null;
  const from = (page - 1) * size + 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-muted-foreground">
      <div className="flex items-center gap-3">
        <span>{from}–{Math.min(total, page * size)} of {total}</span>
        {setSize && (
          <label className="flex items-center gap-1">
            <span>Show</span>
            <select aria-label="Records per page" className="h-8 rounded-md border bg-background px-1 text-sm text-foreground" value={size} onChange={(e) => setSize(Number(e.target.value))}>
              {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        )}
      </div>
      {pages > 1 && (
        <div className="flex gap-1">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="px-2 py-1">Page {page} of {pages}</span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}

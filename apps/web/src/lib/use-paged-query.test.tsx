import { keys } from "@/lib/queryKeys";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { usePagedQuery } from "./use-paged-query";

vi.mock("@/lib/auth", () => ({ useMe: () => ({ data: { orgId: "business-a" } }) }));

describe("paged list state", () => {
  it("resets to page one on filtering and refreshes pages after a save", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const fetchPage = vi.fn(async (from: number, to: number) => ({ rows: [{ id: `${from}-${to}` }], total: 160 }));
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result, rerender } = renderHook(({ q }) => usePagedQuery("jobs", { q }, fetchPage), { initialProps: { q: "" }, wrapper });
    await waitFor(() => expect(result.current.rows).toEqual([{ id: "0-49" }]));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.rows).toEqual([{ id: "50-99" }]));
    rerender({ q: "leaking tap" });
    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(result.current.rows).toEqual([{ id: "0-49" }]));
    const calls = fetchPage.mock.calls.length;
    await act(async () => { await client.invalidateQueries({ queryKey: [keys.jobs] }); });
    expect(fetchPage.mock.calls.length).toBeGreaterThan(calls);
  });
});
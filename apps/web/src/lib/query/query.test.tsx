import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider, useQuery, hashKey, partialMatchKey, replaceEqualDeep } from "./index";

let client: QueryClient;
const wrap = () => {
  client = new QueryClient();
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};
afterEach(() => { client?.clear(); client?.unmount(); vi.useRealTimers(); });

describe("keys", () => {
  it("hashes objects independent of property order", () => {
    expect(hashKey(["a", { x: 1, y: 2 }])).toBe(hashKey(["a", { y: 2, x: 1 }]));
  });
  it("matches prefixes and partial objects", () => {
    expect(partialMatchKey(["jobs", "paged", { q: "x", p: 1 }], ["jobs"])).toBe(true);
    expect(partialMatchKey(["jobs", "paged", { q: "x", p: 1 }], ["jobs", "paged", { q: "x" }])).toBe(true);
    expect(partialMatchKey(["jobs"], ["job"])).toBe(false);
    expect(partialMatchKey(["client", "1"], ["client", "2"])).toBe(false);
  });
  it("keeps identity of unchanged parts", () => {
    const prev = { a: [{ id: 1 }, { id: 2 }], b: { c: 1 } };
    const next = { a: [{ id: 1 }, { id: 3 }], b: { c: 1 } };
    const out = replaceEqualDeep(prev, next);
    expect(out).toEqual(next);
    expect(out.b).toBe(prev.b);
    expect(out.a[0]).toBe(prev.a[0]);
    expect(replaceEqualDeep(prev, JSON.parse(JSON.stringify(prev)))).toBe(prev);
  });
});

describe("useQuery", () => {
  it("starts loading on first render, then shows data", async () => {
    const wrapper = wrap();
    const { result } = renderHook(() => useQuery({ queryKey: ["a"], queryFn: async () => 42 }), { wrapper });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.data).toBe(42));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isSuccess).toBe(true);
  });

  it("shares one request between components using the same key", async () => {
    const wrapper = wrap();
    const fn = vi.fn(async () => "x");
    const a = renderHook(() => useQuery({ queryKey: ["s"], queryFn: fn }), { wrapper });
    const b = renderHook(() => useQuery({ queryKey: ["s"], queryFn: fn }), { wrapper });
    await waitFor(() => expect(a.result.current.data).toBe("x"));
    await waitFor(() => expect(b.result.current.data).toBe("x"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not fetch when disabled, fetches once enabled", async () => {
    const wrapper = wrap();
    const fn = vi.fn(async () => 1);
    const { result, rerender } = renderHook(({ on }) => useQuery({ queryKey: ["d"], queryFn: fn, enabled: on }), { wrapper, initialProps: { on: false } });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isPending).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(fn).not.toHaveBeenCalled();
    rerender({ on: true });
    await waitFor(() => expect(result.current.data).toBe(1));
  });

  it("switches entry when the key changes", async () => {
    const wrapper = wrap();
    const { result, rerender } = renderHook(({ k }) => useQuery({ queryKey: ["k", k], queryFn: async () => `v${k}` }), { wrapper, initialProps: { k: 1 } });
    await waitFor(() => expect(result.current.data).toBe("v1"));
    rerender({ k: 2 });
    await waitFor(() => expect(result.current.data).toBe("v2"));
  });

  it("applies select and keeps the selected value stable", async () => {
    const wrapper = wrap();
    const { result, rerender } = renderHook(() => useQuery({ queryKey: ["sel"], queryFn: async () => [1, 2, 3], select: (d: number[]) => d.filter((x) => x > 1) }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([2, 3]));
    const first = result.current.data;
    rerender();
    expect(result.current.data).toBe(first);
  });

  it("invalidateQueries refetches matching queries on screen (prefix match)", async () => {
    const wrapper = wrap();
    let n = 0;
    const { result } = renderHook(() => useQuery({ queryKey: ["jobs", "paged", 1], queryFn: async () => ++n }), { wrapper });
    await waitFor(() => expect(result.current.data).toBe(1));
    await act(() => client.invalidateQueries({ queryKey: ["jobs"] }));
    await waitFor(() => expect(result.current.data).toBe(2));
    await act(() => client.invalidateQueries({ queryKey: ["quotes"] }));
    expect(result.current.data).toBe(2);
  });

  it("setQueryData updates every component using the key", async () => {
    const wrapper = wrap();
    const { result } = renderHook(() => useQuery({ queryKey: ["list"], queryFn: async () => [{ id: 1, v: "a" }], staleTime: Infinity }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: 1, v: "a" }]));
    act(() => { client.setQueryData(["list"], (old: { id: number; v: string }[] | undefined) => old?.map((x) => ({ ...x, v: "b" }))); });
    await waitFor(() => expect(result.current.data).toEqual([{ id: 1, v: "b" }]));
  });

  it("retries a failing fetch 3 times, then reports the error", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const wrapper = wrap();
    const fn = vi.fn(async () => { throw new Error("boom"); });
    const { result } = renderHook(() => useQuery({ queryKey: ["err"], queryFn: fn }), { wrapper });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000 + 2000 + 4000 + 100); });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fn).toHaveBeenCalledTimes(4);
    expect((result.current.error as Error).message).toBe("boom");
  });

  it("retry: false fails at once", async () => {
    const wrapper = wrap();
    const fn = vi.fn(async () => { throw new Error("no"); });
    const { result } = renderHook(() => useQuery({ queryKey: ["e1"], queryFn: fn, retry: false }), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("serves fresh cache within staleTime without refetching on remount", async () => {
    const wrapper = wrap();
    const fn = vi.fn(async () => "z");
    const a = renderHook(() => useQuery({ queryKey: ["st"], queryFn: fn, staleTime: 60_000 }), { wrapper });
    await waitFor(() => expect(a.result.current.data).toBe("z"));
    a.unmount();
    const b = renderHook(() => useQuery({ queryKey: ["st"], queryFn: fn, staleTime: 60_000 }), { wrapper });
    expect(b.result.current.data).toBe("z");
    await new Promise((r) => setTimeout(r, 20));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("refetches stale data on remount while still showing the cached value", async () => {
    const wrapper = wrap();
    let n = 0;
    const fn = vi.fn(async () => ++n);
    const a = renderHook(() => useQuery({ queryKey: ["re"], queryFn: fn }), { wrapper });
    await waitFor(() => expect(a.result.current.data).toBe(1));
    a.unmount();
    const b = renderHook(() => useQuery({ queryKey: ["re"], queryFn: fn }), { wrapper });
    expect(b.result.current.data).toBe(1);
    expect(b.result.current.isFetching).toBe(true);
    await waitFor(() => expect(b.result.current.data).toBe(2));
  });

  it("refetch() returns the new result", async () => {
    const wrapper = wrap();
    let n = 0;
    const { result } = renderHook(() => useQuery({ queryKey: ["rf"], queryFn: async () => ++n }), { wrapper });
    await waitFor(() => expect(result.current.data).toBe(1));
    let out: unknown;
    await act(async () => { out = (await result.current.refetch()).data; });
    expect(out).toBe(2);
  });

  it("clear() drops all cached data", async () => {
    const wrapper = wrap();
    const { result } = renderHook(() => useQuery({ queryKey: ["c"], queryFn: async () => 1 }), { wrapper });
    await waitFor(() => expect(result.current.data).toBe(1));
    client.clear();
    expect(client.getQueryData(["c"])).toBeUndefined();
  });
});

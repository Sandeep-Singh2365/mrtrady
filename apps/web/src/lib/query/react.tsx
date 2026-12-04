"use client";
// React bindings for the query cache: QueryClientProvider, useQueryClient, useQuery.
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { isFocused, isOnline, QueryClient, type FetchStatus, type Query, type QueryFunctionContext, type QueryObserverLike, type QueryStatus, type RetryValue } from "./client";
import { replaceEqualDeep, type QueryKey } from "./keys";

export type UseQueryOptions<TQueryFnData = unknown, TData = TQueryFnData> = {
  queryKey: QueryKey;
  queryFn?: (ctx: QueryFunctionContext) => Promise<TQueryFnData> | TQueryFnData;
  enabled?: boolean;
  staleTime?: number;
  select?: (data: TQueryFnData) => TData;
  refetchInterval?: number | false | ((query: Query<TQueryFnData>) => number | false | undefined);
  refetchIntervalInBackground?: boolean;
  refetchOnWindowFocus?: boolean | "always";
  refetchOnReconnect?: boolean | "always";
  refetchOnMount?: boolean | "always";
  retry?: RetryValue;
  meta?: Record<string, unknown>;
};

export type UseQueryResult<TData = unknown> = {
  data: TData | undefined;
  error: Error | null;
  status: QueryStatus;
  fetchStatus: FetchStatus;
  isPending: boolean;
  isLoading: boolean;
  isFetching: boolean;
  isRefetching: boolean;
  isSuccess: boolean;
  isError: boolean;
  isLoadingError: boolean;
  isRefetchError: boolean;
  isPaused: boolean;
  isStale: boolean;
  isFetched: boolean;
  dataUpdatedAt: number;
  errorUpdatedAt: number;
  failureCount: number;
  failureReason: unknown;
  refetch: () => Promise<UseQueryResult<TData>>;
};

// Notifications are batched into one microtask so a burst of cache updates causes one render.
const pending = new Set<() => void>();
let scheduled = false;
function schedule(fn: () => void) {
  pending.add(fn);
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => { scheduled = false; const fns = [...pending]; pending.clear(); fns.forEach((f) => f()); });
}

class QueryObserver<TQueryFnData, TData> implements QueryObserverLike {
  query!: Query<TQueryFnData>;
  private listeners = new Set<() => void>();
  private tracked = new Set<keyof UseQueryResult>();
  private result!: UseQueryResult<TData>;
  private selectMemo: { data: TQueryFnData; select: (d: TQueryFnData) => TData; value: TData } | undefined;
  private interval: ReturnType<typeof setInterval> | undefined;
  private intervalMs: number | false = false;
  private committed: { query: Query<TQueryFnData>; enabled: boolean } | undefined;

  constructor(private client: QueryClient, public options: UseQueryOptions<TQueryFnData, TData>) {
    this.updateQuery();
    this.result = this.createResult(false);
  }

  // ---- QueryObserverLike ----
  isEnabled() { return this.options.enabled !== false; }
  staleTime() { return this.options.staleTime ?? 0; }
  refetchOnWindowFocus() { return this.options.refetchOnWindowFocus ?? true; }
  refetchOnReconnect() { return this.options.refetchOnReconnect ?? true; }
  onQueryUpdate() {
    const prev = this.result;
    const next = this.createResult(false);
    this.result = next;
    if (this.listeners.size && this.changed(prev, next)) this.listeners.forEach((l) => schedule(l));
    this.updateInterval();
  }

  private updateQuery() {
    const q = this.client.build<TQueryFnData>(this.options.queryKey);
    q.setOptions({ queryFn: this.options.queryFn, retry: this.options.retry, meta: this.options.meta });
    const prev = this.query;
    this.query = q;
    return prev;
  }

  private changed(a: UseQueryResult<TData>, b: UseQueryResult<TData>) {
    const keys = this.tracked.size ? [...this.tracked] : (Object.keys(b) as (keyof UseQueryResult)[]);
    return keys.some((k) => k !== "refetch" && a[k] !== b[k]);
  }

  private shouldFetchOnMount() {
    const s = this.query.state;
    if (!this.isEnabled()) return false;
    if (s.data === undefined) return true;
    const onMount = this.options.refetchOnMount ?? true;
    return onMount === "always" || (onMount !== false && this.query.isStaleByTime(this.staleTime()));
  }

  createResult(optimistic: boolean): UseQueryResult<TData> {
    const s = this.query.state;
    let { status, fetchStatus } = s;
    // Show "loading" in the very render that will start a fetch: before first subscribe (mount), or when the
    // key / enabled flag just changed while mounted.
    const mounted = this.listeners.size > 0;
    const c = this.committed;
    const fetchOptionally = mounted && !!c && (c.query !== this.query || (!c.enabled && this.isEnabled())) && this.isEnabled() && this.query.isStaleByTime(this.staleTime());
    if (optimistic && ((!mounted && this.shouldFetchOnMount()) || fetchOptionally) && fetchStatus === "idle") {
      fetchStatus = isOnline() ? "fetching" : "paused";
      if (s.data === undefined) status = "pending";
    }
    let data: TData | undefined;
    const sel = this.options.select;
    if (s.data !== undefined && sel) {
      const m = this.selectMemo;
      if (m && m.data === s.data && m.select === sel) data = m.value;
      else {
        const value = replaceEqualDeep(this.result?.data, sel(s.data));
        this.selectMemo = { data: s.data, select: sel, value };
        data = value;
      }
    } else {
      data = s.data as unknown as TData | undefined;
    }
    const isFetching = fetchStatus === "fetching";
    const isPending = status === "pending";
    const isError = status === "error";
    return {
      data, error: (s.error ?? null) as Error | null, status, fetchStatus,
      isPending, isLoading: isPending && isFetching, isFetching, isRefetching: isFetching && !isPending,
      isSuccess: status === "success", isError, isLoadingError: isError && s.dataUpdatedAt === 0, isRefetchError: isError && s.dataUpdatedAt !== 0,
      isPaused: fetchStatus === "paused", isStale: this.query.isStaleByTime(this.staleTime()),
      isFetched: s.dataUpdateCount > 0 || s.errorUpdateCount > 0,
      dataUpdatedAt: s.dataUpdatedAt, errorUpdatedAt: s.errorUpdatedAt, failureCount: s.failureCount, failureReason: s.failureReason,
      refetch: this.refetch,
    };
  }

  refetch = async () => {
    await this.query.fetch({ cancelRefetch: true });
    this.result = this.createResult(false);
    return this.result;
  };

  /** Render-time: adopt the latest options without side effects and return the result to show now. */
  getOptimisticResult(options: UseQueryOptions<TQueryFnData, TData>) {
    this.options = options;
    if (this.client.get(options.queryKey) !== this.query) this.updateQuery();
    else this.query.setOptions({ queryFn: options.queryFn, retry: options.retry, meta: options.meta });
    return this.createResult(true);
  }

  getCurrentResult = () => this.result;

  /** Records which fields the component reads, so it only re-renders when one of those changes. */
  trackResult(result: UseQueryResult<TData>): UseQueryResult<TData> {
    const tracked = this.tracked;
    const out = {} as UseQueryResult<TData>;
    (Object.keys(result) as (keyof UseQueryResult<TData>)[]).forEach((k) => {
      Object.defineProperty(out, k, { enumerable: true, configurable: false, get: () => { tracked.add(k); return result[k]; } });
    });
    return out;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.query.addObserver(this);
      this.committed = { query: this.query, enabled: this.isEnabled() };
      if (this.shouldFetchOnMount()) void this.query.fetch();
      this.result = this.createResult(false);
      this.updateInterval();
    }
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) { (this.committed?.query ?? this.query).removeObserver(this); this.committed = undefined; clearInterval(this.interval); this.interval = undefined; this.intervalMs = false; }
    };
  };

  /** After render: switch cache entry when the key changed, fetch when newly enabled or stale. */
  commitOptions() {
    const c = this.committed;
    if (!this.listeners.size || !c) return;
    const switched = c.query !== this.query;
    if (switched) { c.query.removeObserver(this); this.query.addObserver(this); }
    const becameEnabled = !c.enabled && this.isEnabled();
    this.committed = { query: this.query, enabled: this.isEnabled() };
    if ((switched || becameEnabled) && this.isEnabled() && this.query.isStaleByTime(this.staleTime())) void this.query.fetch();
    this.result = this.createResult(false);
    this.updateInterval();
  }

  private updateInterval() {
    const ri = this.options.refetchInterval;
    const ms = typeof ri === "function" ? ri(this.query) ?? false : ri ?? false;
    const want = this.listeners.size && this.isEnabled() && ms && ms > 0 ? ms : false;
    if (want === this.intervalMs) return;
    clearInterval(this.interval);
    this.interval = undefined;
    this.intervalMs = want;
    if (want) this.interval = setInterval(() => { if (this.options.refetchIntervalInBackground || isFocused()) void this.query.fetch({ cancelRefetch: false }); }, want);
  }
}

const QueryClientContext = createContext<QueryClient | null>(null);

export function QueryClientProvider({ client, children }: { client: QueryClient; children: ReactNode }) {
  return <QueryClientContext.Provider value={client}>{children}</QueryClientContext.Provider>;
}

export function useQueryClient(): QueryClient {
  const c = useContext(QueryClientContext);
  if (!c) throw new Error("No QueryClient set, use QueryClientProvider to set one");
  return c;
}

export function useQuery<TQueryFnData = unknown, TData = TQueryFnData>(options: UseQueryOptions<TQueryFnData, TData>): UseQueryResult<TData> {
  const client = useQueryClient();
  const [observer] = useState(() => new QueryObserver<TQueryFnData, TData>(client, options));
  const result = observer.getOptimisticResult(options);
  useSyncExternalStore(useCallback((onChange) => observer.subscribe(onChange), [observer]), observer.getCurrentResult, observer.getCurrentResult);
  const queryAfter = observer.query;
  useEffect(() => {
    observer.commitOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [observer, queryAfter, options.enabled]);
  return observer.trackResult(result);
}

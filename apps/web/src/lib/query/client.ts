// In-house query cache. Replaces @tanstack/react-query with the same behaviour this app relies on:
//  - one cache entry per key, shared by every component that asks for it; in-flight requests are deduplicated
//  - data is fresh for `staleTime` (default 0): mounting, window focus and reconnect refetch stale data in the
//    background while the cached data keeps showing
//  - failed fetches retry 3 times (1 s, 2 s, 4 s); while offline, fetching pauses and resumes on reconnect
//  - unused entries are dropped 5 minutes after the last component using them unmounts
//  - invalidateQueries marks matching entries stale and refetches the ones on screen
//  - unchanged data keeps its identity after a refetch (structural sharing)
import { hashKey, partialMatchKey, replaceEqualDeep, type QueryKey } from "./keys";

export type QueryStatus = "pending" | "error" | "success";
export type FetchStatus = "fetching" | "paused" | "idle";
export type QueryFunctionContext = { queryKey: QueryKey; signal: AbortSignal; meta: Record<string, unknown> | undefined };
export type RetryValue = boolean | number | ((failureCount: number, error: unknown) => boolean);

export type QueryState<T = unknown> = {
  data: T | undefined;
  dataUpdatedAt: number;
  dataUpdateCount: number;
  error: unknown;
  errorUpdatedAt: number;
  errorUpdateCount: number;
  failureCount: number;
  failureReason: unknown;
  status: QueryStatus;
  fetchStatus: FetchStatus;
  isInvalidated: boolean;
};

export type QueryFilters = { queryKey?: QueryKey; exact?: boolean; predicate?: (query: Query) => boolean; type?: "all" | "active" | "inactive" };
export type InvalidateFilters = QueryFilters & { refetchType?: "active" | "inactive" | "all" | "none" };

export const DEFAULT_GC_TIME = 5 * 60 * 1000;
const defaultRetryDelay = (failureCount: number) => Math.min(1000 * 2 ** failureCount, 30000);
const isServer = typeof window === "undefined";

// ---------- focus and connectivity ----------
type Listener = () => void;
const focusListeners = new Set<Listener>();
const onlineListeners = new Set<Listener>();
export const isOnline = () => isServer || typeof navigator === "undefined" || navigator.onLine !== false;
export const isFocused = () => isServer || typeof document === "undefined" || document.visibilityState !== "hidden";
if (!isServer) {
  const focus = () => { if (isFocused()) focusListeners.forEach((l) => l()); };
  window.addEventListener("visibilitychange", focus, false);
  window.addEventListener("online", () => onlineListeners.forEach((l) => l()), false);
}

// ---------- one cache entry ----------
export type QueryObserverLike = { isEnabled(): boolean; onQueryUpdate(): void; staleTime(): number; refetchOnWindowFocus(): boolean | "always"; refetchOnReconnect(): boolean | "always" };

export class Query<T = unknown> {
  readonly queryHash: string;
  state: QueryState<T>;
  observers = new Set<QueryObserverLike>();
  private fn: ((ctx: QueryFunctionContext) => Promise<T> | T) | undefined;
  private retry: RetryValue;
  private meta: Record<string, unknown> | undefined;
  private gcTimer: ReturnType<typeof setTimeout> | undefined;
  private run: { promise: Promise<T>; controller: AbortController; cancelled: boolean; resumePaused: (() => void) | undefined; prev: QueryState<T> } | undefined;

  constructor(private cache: QueryClient, readonly queryKey: QueryKey) {
    this.queryHash = hashKey(queryKey);
    this.retry = cache.defaultRetry;
    this.state = { data: undefined, dataUpdatedAt: 0, dataUpdateCount: 0, error: null, errorUpdatedAt: 0, errorUpdateCount: 0,
      failureCount: 0, failureReason: null, status: "pending", fetchStatus: "idle", isInvalidated: false };
  }

  setOptions(o: { queryFn?: ((ctx: QueryFunctionContext) => Promise<T> | T) | undefined; retry?: RetryValue | undefined; meta?: Record<string, unknown> | undefined }) {
    if (o.queryFn) this.fn = o.queryFn;
    if (o.retry !== undefined) this.retry = o.retry;
    if (o.meta !== undefined) this.meta = o.meta;
  }

  isActive() { return [...this.observers].some((o) => o.isEnabled()); }
  isStaleByTime(staleTime: number) {
    if (this.state.data === undefined || this.state.isInvalidated) return true;
    if (staleTime === Infinity) return false;
    return this.state.dataUpdatedAt + staleTime <= Date.now();
  }

  private set(patch: Partial<QueryState<T>>) {
    this.state = { ...this.state, ...patch };
    this.observers.forEach((o) => o.onQueryUpdate());
  }

  addObserver(o: QueryObserverLike) { this.observers.add(o); clearTimeout(this.gcTimer); }
  removeObserver(o: QueryObserverLike) {
    this.observers.delete(o);
    if (!this.observers.size) this.scheduleGc();
  }
  scheduleGc() {
    clearTimeout(this.gcTimer);
    if (isServer) return;
    this.gcTimer = setTimeout(() => { if (!this.observers.size && this.state.fetchStatus === "idle") this.cache.remove(this); }, DEFAULT_GC_TIME);
  }

  setData(updater: unknown) {
    const next = typeof updater === "function" ? (updater as (old: T | undefined) => T | undefined)(this.state.data) : (updater as T | undefined);
    if (next === undefined) return undefined;
    const data = replaceEqualDeep(this.state.data, next);
    this.set({ data, dataUpdatedAt: Date.now(), dataUpdateCount: this.state.dataUpdateCount + 1, status: "success", error: null, isInvalidated: false });
    return data;
  }

  invalidate() { if (!this.state.isInvalidated) this.set({ isInvalidated: true }); }

  cancel(revert = true) {
    const r = this.run;
    if (!r) return;
    r.cancelled = true;
    r.controller.abort();
    this.run = undefined;
    if (revert) this.set({ ...r.prev, fetchStatus: "idle" });
  }

  destroy() { clearTimeout(this.gcTimer); this.cancel(false); }

  /** Starts a fetch, or joins the one in flight (unless cancelRefetch, which restarts it). */
  fetch(opts: { cancelRefetch?: boolean } = {}): Promise<T | undefined> {
    if (this.run && !this.run.cancelled) {
      if (!opts.cancelRefetch || this.state.data === undefined) return this.run.promise.catch(() => this.state.data);
      this.cancel(false);
    }
    const fn = this.fn;
    if (!fn) return Promise.resolve(this.state.data);
    const controller = new AbortController();
    const run: NonNullable<Query<T>["run"]> = { promise: undefined as unknown as Promise<T>, controller, cancelled: false, resumePaused: undefined, prev: this.state };
    this.run = run;
    this.set({ fetchStatus: isOnline() ? "fetching" : "paused", failureCount: 0, failureReason: null,
      ...(this.state.data === undefined ? { error: null, status: "pending" as const } : {}) });

    const waitOnline = () => new Promise<void>((resolve) => {
      if (isOnline()) return resolve();
      this.set({ fetchStatus: "paused" });
      const l = () => { if (isOnline()) { onlineListeners.delete(l); run.resumePaused = undefined; if (!run.cancelled) this.set({ fetchStatus: "fetching" }); resolve(); } };
      run.resumePaused = l;
      onlineListeners.add(l);
    });

    const attempt = async (failureCount: number): Promise<T> => {
      await waitOnline();
      if (run.cancelled) throw new CancelledError();
      try {
        return await fn({ queryKey: this.queryKey, signal: controller.signal, meta: this.meta });
      } catch (error) {
        if (run.cancelled) throw new CancelledError();
        const r = this.retry;
        const again = isServer ? false : typeof r === "function" ? r(failureCount, error) : r === true ? true : r === false ? false : failureCount < r;
        if (!again) throw error;
        this.set({ failureCount: failureCount + 1, failureReason: error });
        await new Promise((res) => setTimeout(res, defaultRetryDelay(failureCount)));
        if (run.cancelled) throw new CancelledError();
        return attempt(failureCount + 1);
      }
    };

    run.promise = attempt(0).then(
      (data) => {
        if (run.cancelled) return data;
        this.run = undefined;
        const shared = replaceEqualDeep(this.state.data, data);
        this.set({ data: shared, dataUpdatedAt: Date.now(), dataUpdateCount: this.state.dataUpdateCount + 1, error: null, status: "success",
          fetchStatus: "idle", failureCount: 0, failureReason: null, isInvalidated: false });
        if (!this.observers.size) this.scheduleGc();
        return shared;
      },
      (error) => {
        if (run.cancelled || error instanceof CancelledError) throw error;
        this.run = undefined;
        this.set({ error, errorUpdatedAt: Date.now(), errorUpdateCount: this.state.errorUpdateCount + 1, status: "error", fetchStatus: "idle",
          failureCount: this.state.failureCount + 1, failureReason: error });
        if (!this.observers.size) this.scheduleGc();
        throw error;
      },
    );
    // Callers that don't await must not see unhandled rejections; errors are in state.
    run.promise.catch(() => undefined);
    return run.promise.catch(() => this.state.data);
  }

  onFocus() {
    const o = [...this.observers].find((x) => x.isEnabled() && (x.refetchOnWindowFocus() === "always" || (x.refetchOnWindowFocus() && this.isStaleByTime(x.staleTime()))));
    if (o) void this.fetch({ cancelRefetch: false });
  }
  onOnline() {
    const o = [...this.observers].find((x) => x.isEnabled() && (x.refetchOnReconnect() === "always" || (x.refetchOnReconnect() && this.isStaleByTime(x.staleTime()))));
    if (o) void this.fetch({ cancelRefetch: false });
  }
}

export class CancelledError extends Error { constructor() { super("CancelledError"); } }

// ---------- the cache ----------
export class QueryClient {
  private queries = new Map<string, Query<any>>();
  private unsubs: Listener[] = [];
  readonly defaultRetry: RetryValue;

  constructor(opts: { defaultOptions?: { queries?: { retry?: RetryValue } } } = {}) {
    this.defaultRetry = opts.defaultOptions?.queries?.retry ?? 3;
    if (!isServer) {
      const f = () => this.queries.forEach((q) => q.onFocus());
      const o = () => this.queries.forEach((q) => q.onOnline());
      focusListeners.add(f); onlineListeners.add(o);
      this.unsubs.push(() => focusListeners.delete(f), () => onlineListeners.delete(o));
    }
  }

  /** Stops listening to focus/online events (tests). */
  unmount() { this.unsubs.forEach((u) => u()); }

  build<T>(queryKey: QueryKey): Query<T> {
    const hash = hashKey(queryKey);
    let q = this.queries.get(hash) as Query<T> | undefined;
    if (!q) { q = new Query<T>(this, queryKey); this.queries.set(hash, q); }
    return q;
  }
  get<T>(queryKey: QueryKey) { return this.queries.get(hashKey(queryKey)) as Query<T> | undefined; }
  remove(q: Query<any>) { if (this.queries.get(q.queryHash) === q) { q.destroy(); this.queries.delete(q.queryHash); } }

  findAll(f: QueryFilters = {}): Query[] {
    return [...this.queries.values()].filter((q) => {
      if (f.queryKey) {
        if (f.exact ? q.queryHash !== hashKey(f.queryKey) : !partialMatchKey(q.queryKey, f.queryKey)) return false;
      }
      if (f.type === "active" && !q.isActive()) return false;
      if (f.type === "inactive" && q.isActive()) return false;
      return f.predicate ? f.predicate(q) : true;
    });
  }

  getQueryData<T = unknown>(queryKey: QueryKey): T | undefined { return this.get<T>(queryKey)?.state.data; }

  setQueryData<T = unknown>(queryKey: QueryKey, updater: T | undefined | ((old: T | undefined) => T | undefined)): T | undefined {
    return this.build<T>(queryKey).setData(updater);
  }

  /** Marks matching entries stale and refetches the ones on screen. */
  async invalidateQueries(filters: InvalidateFilters = {}): Promise<void> {
    const matched = this.findAll(filters);
    matched.forEach((q) => q.invalidate());
    const type = filters.refetchType ?? "active";
    if (type === "none") return;
    const toFetch = matched.filter((q) => (type === "all" ? true : type === "active" ? q.isActive() : !q.isActive()));
    await Promise.all(toFetch.map((q) => q.fetch({ cancelRefetch: true })));
  }

  async refetchQueries(filters: QueryFilters = {}): Promise<void> {
    await Promise.all(this.findAll(filters).filter((q) => q.isActive()).map((q) => q.fetch({ cancelRefetch: true })));
  }

  async cancelQueries(filters: QueryFilters = {}): Promise<void> { this.findAll(filters).forEach((q) => q.cancel(true)); }

  removeQueries(filters: QueryFilters = {}) { this.findAll(filters).forEach((q) => this.remove(q)); }

  /** Drops everything (used on sign-out / switching business). */
  clear() { [...this.queries.values()].forEach((q) => this.remove(q)); }

  async fetchQuery<T>(o: { queryKey: QueryKey; queryFn: (ctx: QueryFunctionContext) => Promise<T> | T; staleTime?: number }): Promise<T | undefined> {
    const q = this.build<T>(o.queryKey);
    q.setOptions({ queryFn: o.queryFn });
    if (!q.isStaleByTime(o.staleTime ?? 0)) return q.state.data;
    return q.fetch();
  }
}

"use client";
// Screen definitions and navigation (Link, useNavigate, params, search) on top of Next.js navigation.
// Paths use $name placeholders ("/jobs/$id") with params; search params are typed objects.
// Keeps the original screen code unchanged: <Link to="/jobs/$id" params={{ id }} search={{ tab: "notes" }}>,
// useNavigate()({ to, params, search }), Route.useParams(), Route.useSearch(), useRouterState({ select }), ...
import NextLink from "next/link";
import { useParams as useNextParams, usePathname, useRouter as useNextRouter, useSearchParams } from "next/navigation";
import { createContext, forwardRef, useContext, useEffect, useMemo, useState, type AnchorHTMLAttributes, type ReactNode } from "react";
import { queryClient } from "@/lib/query/app-client";

type SearchObj = Record<string, unknown>;
type SearchArg = SearchObj | true | ((prev: SearchObj) => SearchObj) | undefined;
export type NavigateOptions = { to?: string | undefined; href?: string | undefined; params?: Record<string, string | number | undefined> | undefined; search?: SearchArg; hash?: string | undefined; replace?: boolean | undefined; resetScroll?: boolean | undefined; from?: string | undefined };

// ---------- search params: strings as-is, other values as JSON ----------
export function parseSearch(qs: string | URLSearchParams): SearchObj {
  const sp = typeof qs === "string" ? new URLSearchParams(qs.startsWith("?") ? qs.slice(1) : qs) : qs;
  const out: SearchObj = {};
  sp.forEach((v, k) => { try { out[k] = JSON.parse(v); } catch { out[k] = v; } });
  return out;
}
export function stringifySearch(search: SearchObj): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(search)) {
    if (v === undefined) continue;
    sp.set(k, typeof v === "string" ? v : JSON.stringify(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// ---------- paths ----------
/** "/_authenticated/jobs/$id/" + { id } -> "/jobs/123" */
export function buildPath(to: string, params?: Record<string, unknown>) {
  let p = to.replace(/\/_[a-zA-Z0-9]+(?=\/|$)/g, "");   // pathless layout segments
  p = p.replace(/\/([a-zA-Z0-9-]+)_(?=\/|$)/g, "/$1");   // "jobs_" (non-nested) -> "jobs"
  p = p.replace(/\$([a-zA-Z_][a-zA-Z0-9_]*)/g, (_, n) => encodeURIComponent(String(params?.[n] ?? "")));
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p || "/";
}

/** Reactive path + search (search makes the page client-rendered; pages wrap screens in <Suspense>). */
function useCurrent() {
  const pathname = usePathname() ?? "/";
  const sp = useSearchParams();
  const searchStr = sp?.toString() ? `?${sp.toString()}` : "";
  return { pathname, searchStr, search: useMemo(() => parseSearch(searchStr), [searchStr]) };
}
/** Path only + search read at call time: lets links/navigation render on the server (static marketing pages). */
function usePathOnly() {
  const pathname = usePathname() ?? "/";
  return {
    pathname,
    get search() { return typeof window === "undefined" ? {} : parseSearch(window.location.search); },
  };
}

function hrefFor(o: NavigateOptions, cur: { pathname: string; search: SearchObj }) {
  if (o.href) return o.href;
  const path = o.to == null || o.to === "." ? cur.pathname : buildPath(o.to, o.params as Record<string, unknown>);
  let search: SearchObj = {};
  if (o.search === true) search = cur.search;
  else if (typeof o.search === "function") search = o.search(cur.search);
  else if (o.search) search = o.search;
  return path + stringifySearch(search) + (o.hash ? `#${o.hash}` : "");
}

// ---------- Link ----------
type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & NavigateOptions & {
  activeProps?: AnchorHTMLAttributes<HTMLAnchorElement> | (() => AnchorHTMLAttributes<HTMLAnchorElement>);
  inactiveProps?: AnchorHTMLAttributes<HTMLAnchorElement> | (() => AnchorHTMLAttributes<HTMLAnchorElement>);
  activeOptions?: { exact?: boolean; includeSearch?: boolean };
  preload?: unknown;
  children?: ReactNode | ((s: { isActive: boolean }) => ReactNode);
};
export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(props, ref) {
  const { to, href: _href, params, search, hash, replace, resetScroll, from: _from, activeProps, inactiveProps, activeOptions, preload: _p, children, className, ...rest } = props;
  const cur = usePathOnly();
  const href = hrefFor({ to, params, search, hash, href: _href }, cur);
  const target = href.split(/[?#]/)[0]!;
  const isActive = activeOptions?.exact ? cur.pathname === target : target === "/" ? cur.pathname === "/" : cur.pathname === target || cur.pathname.startsWith(target + "/");
  const extra = (isActive ? activeProps : inactiveProps) ?? {};
  const ex = typeof extra === "function" ? extra() : extra;
  const cls = [className, ex.className].filter(Boolean).join(" ") || undefined;
  const external = /^[a-z]+:/i.test(href) || rest.target === "_blank";
  const content = typeof children === "function" ? children({ isActive }) : children;
  if (external) return <a ref={ref} href={href} className={cls} {...rest} {...ex}>{content}</a>;
  return (
    <NextLink ref={ref} {...(rest as Record<string, unknown>)} {...(ex as Record<string, unknown>)} href={href} replace={replace ?? false} scroll={resetScroll !== false} className={cls} data-status={isActive ? "active" : undefined}>
      {content}
    </NextLink>
  );
});

// ---------- navigation hooks ----------
export function useNavigate(_o?: { from?: string }) {
  const router = useNextRouter();
  const cur = usePathOnly();
  return (o: NavigateOptions | string) => {
    const opts = typeof o === "string" ? { to: o } : o;
    const href = hrefFor(opts, cur);
    if (opts.replace) router.replace(href, { scroll: opts.resetScroll !== false });
    else router.push(href, { scroll: opts.resetScroll !== false });
    return Promise.resolve();
  };
}

export function useRouter() {
  const router = useNextRouter();
  const navigate = useNavigate();
  const cur = usePathOnly();
  const searchStr = typeof window === "undefined" ? "" : window.location.search;
  return {
    navigate,
    /** Re-runs data loading: refetch the queries on screen. */
    invalidate: () => { void queryClient.invalidateQueries(); router.refresh(); return Promise.resolve(); },
    history: { back: () => router.back(), forward: () => router.forward(), go: (n: number) => window.history.go(n), canGoBack: () => typeof window !== "undefined" && window.history.length > 1 },
    state: { location: { pathname: cur.pathname, search: cur.search, searchStr, href: cur.pathname + searchStr } },
  };
}

type RouterState = { location: { pathname: string; search: SearchObj; searchStr: string; href: string; hash: string }; status: "idle"; isLoading: false; resolvedLocation?: RouterState["location"] };
export function useRouterState<T = RouterState>(opts?: { select?: (s: RouterState) => T }): T {
  const cur = useCurrent();
  const [hash, setHash] = useState("");
  useEffect(() => { setHash(window.location.hash.replace(/^#/, "")); }, [cur.pathname, cur.searchStr]);
  const loc = { pathname: cur.pathname, search: cur.search, searchStr: cur.searchStr, href: cur.pathname + cur.searchStr, hash };
  const state: RouterState = { location: loc, resolvedLocation: loc, status: "idle", isLoading: false };
  return opts?.select ? opts.select(state) : (state as unknown as T);
}

export function useParams<T = Record<string, string>>(_o?: { strict?: boolean; from?: string }): T {
  const p = useNextParams() ?? {};
  return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? v.join("/") : decodeURIComponent(v as string)])) as T;
}
export function useSearch<T = SearchObj>(_o?: { strict?: boolean; from?: string }): T {
  return useCurrent().search as T;
}
export function useLocation() { return useRouterState().location; }

export function Navigate(o: NavigateOptions) {
  const navigate = useNavigate();
  useEffect(() => { void navigate({ ...o, replace: o.replace ?? true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Blocks leaving the page with unsaved work (browser-level prompt). */
export function useBlocker(o?: { shouldBlockFn?: () => boolean; condition?: boolean; enableBeforeUnload?: boolean | (() => boolean); withResolver?: boolean }) {
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      const block = o?.shouldBlockFn ? o.shouldBlockFn() : o?.condition ?? (typeof o?.enableBeforeUnload === "function" ? o.enableBeforeUnload() : !!o?.enableBeforeUnload);
      if (block) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  });
  return { status: "idle" as const, proceed: () => undefined, reset: () => undefined };
}

export function ClientOnly({ children, fallback = null }: { children: ReactNode | (() => ReactNode); fallback?: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return <>{fallback}</>;
  return <>{typeof children === "function" ? (children as () => ReactNode)() : children}</>;
}

// ---------- layouts: <Outlet /> renders the active Next.js page ----------
const OutletCtx = createContext<ReactNode>(null);
export function OutletProvider({ children, outlet }: { children: ReactNode; outlet: ReactNode }) {
  return <OutletCtx.Provider value={outlet}>{children}</OutletCtx.Provider>;
}
export function Outlet() { return <>{useContext(OutletCtx)}</>; }

// ---------- redirects (used in beforeLoad) ----------
export class Redirect { constructor(public options: NavigateOptions) {} }
export function redirect(o: NavigateOptions): Redirect { return new Redirect(o); }
export function isRedirect(e: unknown): e is Redirect { return e instanceof Redirect; }

// ---------- file routes ----------
type HeadResult = { meta?: Array<Record<string, string | undefined>>; links?: unknown[]; scripts?: unknown[] };
export type RouteOptions = {
  component?: () => ReactNode;
  validateSearch?: ((s: Record<string, unknown>) => any) | { parse: (s: unknown) => any };
  head?: (ctx: { params: any; loaderData?: any }) => HeadResult;
  beforeLoad?: (ctx: { params: any; search: any; location: any }) => unknown;
  ssr?: boolean | "data-only";
  [k: string]: unknown;
};
export type ScreenDefinition = {
  id: string; fullPath: string; options: RouteOptions;
  useParams: <T = any>() => T; useSearch: <T = any>() => T; useRouteContext: () => { queryClient: typeof queryClient }; useLoaderData: () => undefined;
  useNavigate: () => ReturnType<typeof useNavigate>;
};
export function defineScreen(path: string) {
  return (options: RouteOptions): ScreenDefinition => ({
    id: path,
    fullPath: buildPath(path),
    options,
    useParams: <T,>() => useParams<T>(),
    useSearch: <T,>() => {
      const s = useSearch();
      return useMemo(() => {
        const v = options.validateSearch;
        if (!v) return s;
        return typeof v === "function" ? v(s) : v.parse(s);
      }, [s]) as T;
    },
    useRouteContext: () => ({ queryClient }),
    useLoaderData: () => undefined,
    useNavigate: () => useNavigate(),
  });
}
export type ErrorComponentProps = { error: Error; reset: () => void };

/** Renders a file route as a Next.js page: runs beforeLoad (auth redirects), applies head() title/description. */
export function ScreenView({ route }: { route: ScreenDefinition }) {
  const params = useParams();
  const navigate = useNavigate();
  const [allowed, setAllowed] = useState(!route.options.beforeLoad);
  useEffect(() => {
    const head = route.options.head?.({ params });
    const title = head?.meta?.find((m) => m["title"])?.["title"];
    if (title) document.title = title;
    const desc = head?.meta?.find((m) => m["name"] === "description")?.["content"];
    if (desc) document.querySelector('meta[name="description"]')?.setAttribute("content", desc);
  }, [route, params]);
  useEffect(() => {
    if (!route.options.beforeLoad) return;
    let alive = true;
    Promise.resolve()
      .then(() => route.options.beforeLoad!({ params, search: parseSearch(window.location.search), location: window.location }))
      .then(() => alive && setAllowed(true))
      .catch((e) => { if (isRedirect(e)) void navigate({ ...e.options, replace: true }); else throw e; });
    return () => { alive = false; };
  }, [route]); // eslint-disable-line react-hooks/exhaustive-deps
  const C = route.options.component;
  if (!allowed || !C) return null;
  return <C />;
}

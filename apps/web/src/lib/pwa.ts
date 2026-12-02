// The only place the offline service worker is registered. Never in dev, preview or iframes.
function refused() {
  if (process.env.NODE_ENV !== "production") return true;
  if (window.self !== window.top) return true;
  const h = window.location.hostname;
  if (h.endsWith(".vercel.app") && h.includes("-git-")) return true;   // Vercel branch previews
  if (new URLSearchParams(window.location.search).get("sw") === "off") return true;
  return false;
}

export async function registerOfflineSupport() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (refused()) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.filter((r) => r.active?.scriptURL.endsWith("/sw.js") || r.installing?.scriptURL.endsWith("/sw.js") || r.waiting?.scriptURL.endsWith("/sw.js")).map((r) => r.unregister()));
    return;
  }
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

type SyncReg = ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> }; periodicSync?: { register(tag: string, o: { minInterval: number }): Promise<void> } };

/** Ask the browser to retry the offline outbox when connection returns, even if this tab is in the background. */
export async function requestOutboxSync() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || refused()) return;
  try {
    const reg = (await navigator.serviceWorker.ready) as SyncReg;
    await reg.sync?.register("outbox-replay");
    await reg.periodicSync?.register("outbox-replay", { minInterval: 15 * 60 * 1000 }).catch(() => {});
  } catch { /* unsupported (e.g. Safari): foreground replay still runs */ }
}

/** Replay when the worker reports connectivity is back. */
export function listenForOutboxSync(replay: () => unknown) {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return () => {};
  const fn = (e: MessageEvent) => { if (e.data?.type === "replay-outbox") replay(); };
  navigator.serviceWorker.addEventListener("message", fn);
  return () => navigator.serviceWorker.removeEventListener("message", fn);
}

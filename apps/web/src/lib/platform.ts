// Which shell is the app running in? Same app and backend everywhere; only small tweaks differ.
export type Shell = "ios" | "android" | "desktop" | "installed" | "browser";
export function currentShell(): Shell {
  if (typeof window === "undefined") return "browser";
  const w = window as unknown as { Capacitor?: { getPlatform?: () => string }; process?: { versions?: { electron?: string } } };
  const cap = w.Capacitor?.getPlatform?.();
  if (cap === "ios" || cap === "android") return cap;
  if (navigator.userAgent.includes("Electron")) return "desktop";
  if (window.matchMedia?.("(display-mode: standalone)").matches) return "installed";
  return "browser";
}

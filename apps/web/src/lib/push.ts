import { workspaceRepo } from "@/lib/repos/workspace";

const toKey = (b64: string) => { const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
const b64u = (buf: ArrayBuffer | null) => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "");

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** Ask permission and register this device for alerts. Needs the installed/published app (service worker). */
export async function enablePush(vapidPublicKey: string, userId: string) {
  if (!pushSupported()) throw new Error("This browser can't receive notifications. On iPhone, add Mr Trady to your Home Screen first.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications were blocked. Allow them in your browser settings.");
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
  if (!reg) throw new Error("Notifications work in the published app, not in the editor preview.");
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(vapidPublicKey) as BufferSource }));
  const { error } = await workspaceRepo.savePushSubscription({ user_id: userId, endpoint: sub.endpoint, p256dh: b64u(sub.getKey("p256dh")), auth: b64u(sub.getKey("auth")), user_agent: navigator.userAgent.slice(0, 200) });
  if (error) throw new Error(error.message);
}

export async function disablePush() {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await workspaceRepo.removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
}

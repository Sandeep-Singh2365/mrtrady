import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export function getPosition(): Promise<GeolocationPosition | null> {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(res, () => res(null), { enableHighAccuracy: true, timeout: 10000 });
  });
}

export type TrackCtx = { jobId?: string | null | undefined; status?: "on_my_way" | "on_site" | "working" | undefined };
const PAUSE_KEY = "mt_tracking_paused";
/** The technician can pause sharing at any time (privacy, ServiceM8-style). */
export const trackingPaused = () => typeof window !== "undefined" && localStorage.getItem(PAUSE_KEY) === "1";
export function setTrackingPaused(v: boolean) { localStorage.setItem(PAUSE_KEY, v ? "1" : "0"); window.dispatchEvent(new Event("mt-tracking")); }

export async function sendLocation(userId: string, ctx: TrackCtx = {}) {
  if (trackingPaused()) return null;
  const p = await getPosition();
  if (!p) return null;
  await supabase.from("staff_locations").insert({ user_id: userId, lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy ?? null, job_id: ctx.jobId ?? null, status: ctx.status ?? null });
  return p;
}

type BgPlugin = { addWatcher(o: Record<string, unknown>, cb: (loc?: { latitude: number; longitude: number; accuracy?: number }, err?: unknown) => void): Promise<string>; removeWatcher(o: { id: string }): Promise<void> };
/** Native background geolocation plugin, present only inside the phone app builds. */
function bgPlugin(): BgPlugin | null {
  const w = typeof window !== "undefined" ? (window as unknown as { Capacitor?: { Plugins?: Record<string, unknown> } }) : null;
  return (w?.Capacitor?.Plugins?.["BackgroundGeolocation"] as BgPlugin | undefined) ?? null;
}

/** While active, send location on an interval: every 3 minutes on site, every 30 seconds while travelling ("On my way"). */
export function useLocationSharing(userId: string | undefined, active: boolean, everyMs = 180000, ctx: TrackCtx = {}) {
  const { jobId = null, status } = ctx;
  useEffect(() => {
    if (!userId || !active) return;
    const bg = bgPlugin();
    if (bg) {
      // Phone app: keeps reporting with the screen off, throttled to the same interval.
      let last = 0; let watcher: string | null = null;
      bg.addWatcher({ backgroundMessage: "Sharing your location with the office while you're working.", backgroundTitle: "Mr Trady — location on", requestPermissions: true, distanceFilter: 50 }, (loc) => {
        if (!loc || trackingPaused() || Date.now() - last < everyMs / 2) return;
        last = Date.now();
        void supabase.from("staff_locations").insert({ user_id: userId, lat: loc.latitude, lng: loc.longitude, accuracy: loc.accuracy ?? null, job_id: jobId, status: status ?? null });
      }).then((id) => { watcher = id; });
      return () => { if (watcher) void bg.removeWatcher({ id: watcher }); };
    }
    sendLocation(userId, { jobId, status });
    const t = setInterval(() => sendLocation(userId, { jobId, status }), everyMs);
    return () => clearInterval(t);
  }, [userId, active, everyMs, jobId, status]);
}

/** Straight-line distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Rough live ETA: road distance ≈ 1.3 × straight line at an average 40 km/h in town. */
export function liveEtaMinutes(km: number) {
  return Math.max(1, Math.round(((km * 1.3) / 40) * 60));
}

/** Geofence: while travelling, watch position and fire once when within `radiusM` of the site. */
export function useArrival(site: { lat: number; lng: number } | null, active: boolean, onArrive: () => void, radiusM = 150) {
  useEffect(() => {
    if (!site || !active || typeof navigator === "undefined" || !navigator.geolocation) return;
    let fired = false;
    const id = navigator.geolocation.watchPosition((p) => {
      if (fired) return;
      if (distanceKm({ lat: p.coords.latitude, lng: p.coords.longitude }, site) * 1000 <= radiusM) { fired = true; onArrive(); }
    }, () => {}, { enableHighAccuracy: true, maximumAge: 30_000 });
    return () => navigator.geolocation.clearWatch(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site?.lat, site?.lng, active, radiusM]);
}

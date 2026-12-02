// Geofence prompts (pure, tested): ask to start when arriving, to stop when leaving.
import { distanceKm } from "@/lib/location";

export const ARRIVE_M = 150;
export const LEAVE_M = 300; // hysteresis so GPS jitter doesn't nag

export type GeoPrompt = "start" | "stop" | null;

export function geofencePrompt(pos: { lat: number; lng: number }, site: { lat: number; lng: number } | null, timerRunning: boolean): GeoPrompt {
  if (!site) return null;
  const m = distanceKm(pos, site) * 1000;
  if (!timerRunning && m <= ARRIVE_M) return "start";
  if (timerRunning && m >= LEAVE_M) return "stop";
  return null;
}

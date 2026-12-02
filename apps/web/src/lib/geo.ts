import { supabase } from "@/integrations/supabase/client";

export type LatLng = { lat: number; lng: number };

/** Look up an address on OpenStreetMap (free, 1 request per second). */
export async function geocode(address: string): Promise<LatLng | null> {
  const exact = await lookup(address);
  if (exact) return exact;
  // Street not found: fall back to the suburb so the job still shows roughly in the right place.
  const suburb = address.split(",").slice(1).join(",").trim();
  if (!suburb) return null;
  await new Promise((res) => setTimeout(res, 1100));
  return lookup(suburb);
}

async function lookup(address: string): Promise<LatLng | null> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=au,nz&q=${encodeURIComponent(address)}`);
  if (!r.ok) return null;
  const [hit] = (await r.json()) as { lat: string; lon: string }[];
  return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
}

/** Fill in map positions for sites that don't have one yet. Returns how many were found. */
export async function ensureSiteCoords(sites: { id: string; address: string | null; lat: number | null; lng: number | null }[]) {
  let found = 0;
  for (const s of sites.filter((x) => x.address && x.lat == null).slice(0, 15)) {
    const p = await geocode(s.address!).catch(() => null);
    if (p) { found++; await supabase.from("client_sites").update(p).eq("id", s.id); }
    await new Promise((res) => setTimeout(res, 1100));
  }
  return found;
}

/** Driving route through points in order (public OSRM server). */
export async function drivingRoute(points: LatLng[]) {
  if (points.length < 2) return null;
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`);
  if (!r.ok) return null;
  const j = await r.json();
  const route = j.routes?.[0];
  if (!route) return null;
  return {
    line: (route.geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng] as [number, number]),
    legs: (route.legs as { duration: number; distance: number }[]).map((l) => ({ minutes: Math.round(l.duration / 60), km: Math.round(l.distance / 100) / 10 })),
  };
}

export type Weather = { temp_c: number; wind_kmh: number; wind_dir: number; humidity: number; rain_mm: number };

/** Current weather at a point (Open-Meteo, free, no key). */
export async function currentWeather(p: LatLng): Promise<Weather | null> {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lng}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m&wind_speed_unit=kmh`);
  if (!r.ok) return null;
  const c = (await r.json()).current;
  if (!c) return null;
  return { temp_c: c.temperature_2m, wind_kmh: c.wind_speed_10m, wind_dir: c.wind_direction_10m, humidity: c.relative_humidity_2m, rain_mm: c.precipitation };
}

/** Put a newly saved site on the map in the background (never blocks the save). */
export function geocodeSiteLater(id: string, address: string) {
  if (!address.trim() || typeof window === "undefined") return;
  void geocode(address).then((p) => (p ? supabase.from("client_sites").update(p).eq("id", id) : null)).catch(() => undefined);
}

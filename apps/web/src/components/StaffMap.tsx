import { keys } from "@/lib/queryKeys";
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatDistanceToNow } from "date-fns";
import { staffLocationsRepo } from "@/lib/repos/staffLocations";

const STATUS: Record<string, string> = { on_my_way: "On my way", on_site: "On site", working: "Working" };
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const stale = (at: string) => Date.now() - new Date(at).getTime() > 20 * 60_000;

export default function StaffMap() {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  const { data = [] } = useQuery({
    queryKey: [keys.staffLocations],
    refetchInterval: 15000,
    queryFn: staffLocationsRepo.latest,
  });

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current).setView([-33.87, 151.21], 10);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap" }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (!layer.current || !map.current) return;
    layer.current.clearLayers();
    data.forEach((r) => {
      L.circleMarker([r.lat, r.lng], { radius: 10, color: r.profiles?.color ?? "#f97316", fillOpacity: 0.8 })
        .bindPopup(`<b>${esc(r.full_name ?? "Staff")}</b><br/>${STATUS[r.status ?? ""] ?? "Working"}${r.job_no ? ` · Job #${r.job_no}` : ""}<br/>${formatDistanceToNow(new Date(r.recorded_at))} ago`)
        .addTo(layer.current!);
    });
    if (data.length && !fitted.current) { fitted.current = true; map.current.fitBounds(L.latLngBounds(data.map((r) => [r.lat, r.lng])), { maxZoom: 14, padding: [40, 40] }); }
  }, [data]);

  return (
    <div className="space-y-2">
      <div ref={el} className="h-[70vh] rounded-lg border" />
      {data.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((r) => (
            <li key={r.user_id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-md border bg-card p-2 text-sm">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.color ?? "#f97316" }} />
              <div className="min-w-0">
                <div className="truncate font-medium">{r.full_name ?? "Staff"}</div>
                <div className="truncate text-xs text-muted-foreground">{stale(r.recorded_at) ? "Idle / last seen" : STATUS[r.status ?? ""] ?? "Working"}{r.job_no ? ` · #${r.job_no} ${r.job_title ?? ""}` : ""} · {formatDistanceToNow(new Date(r.recorded_at))} ago</div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data.length === 0 && <p className="text-sm text-muted-foreground">No staff have shared a location in the last 12 hours. Locations are sent while staff are checked in on a job.</p>}
    </div>
  );
}

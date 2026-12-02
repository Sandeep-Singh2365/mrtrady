import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapPin = { id: string; lat: number; lng: number; label: string /* plain text, newlines allowed */; color?: string; number?: number; kind?: "job" | "staff" };

/** Leaflet map with job pins (numbered when a route), staff pins, and an optional route line. */
export default function JobsMap({ pins, line, height = "h-[420px]" }: { pins: MapPin[]; line?: [number, number][] | null; height?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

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
    pins.forEach((p) => {
      const color = p.color || "#f97316";
      const html = p.kind === "staff"
        ? `<div style="background:${color};width:16px;height:16px;border-radius:50%;border:3px solid white;box-shadow:0 0 0 2px ${color}"></div>`
        : `<div style="background:${color};color:white;width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:grid;place-items:center;border:2px solid white;box-shadow:0 1px 4px #0006"><span style="transform:rotate(45deg);font:700 12px sans-serif">${p.number ?? ""}</span></div>`;
      L.marker([p.lat, p.lng], { icon: L.divIcon({ html, className: "", iconSize: [26, 26], iconAnchor: [13, 26] }) }).bindPopup(() => { const d = document.createElement("div"); d.style.whiteSpace = "pre-line"; d.textContent = p.label; return d; }).addTo(layer.current!);
    });
    if (line?.length) L.polyline(line, { color: "#2563eb", weight: 5, opacity: 0.7 }).addTo(layer.current);
    const pts = [...pins.map((p) => [p.lat, p.lng] as [number, number]), ...(line ?? [])];
    if (pts.length) map.current.fitBounds(L.latLngBounds(pts), { maxZoom: 14, padding: [40, 40] });
  }, [pins, line]);

  return <div ref={el} className={`${height} w-full rounded-lg border`} />;
}

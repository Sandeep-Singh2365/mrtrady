import { useEffect, useRef } from "react";
import { useNavigate } from "@/lib/navigation";
import { toast } from "@/lib/toast";
import { fieldPlusRepo, geoRepo } from "@/lib/repos/fieldPlus";
import { getPosition } from "@/lib/location";
import { geofencePrompt } from "@/lib/geofence";

/** While My Day is open: every 2 minutes, offer "Start job?" on arrival and "Stop timer?" when leaving site. */
export function GeofenceWatcher({ userId, jobs }: { userId: string; jobs: { id: string; job_no: number; title: string; site_id: string | null; status: string }[] }) {
  const navigate = useNavigate();
  const asked = useRef(new Set<string>());
  const list = jobs.filter((j) => !["completed", "invoiced", "paid", "cancelled"].includes(j.status) && j.site_id);
  const sig = list.map((j) => j.id).join(",");
  useEffect(() => {
    if (!list.length) return;
    let stop = false;
    async function tick() {
      const pos = await getPosition();
      if (!pos || stop) return;
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const running = await geoRepo.openTimer(userId).catch(() => null);
      const candidates = running ? list.filter((j) => j.id === running) : list;
      for (const j of candidates) {
        const s = await fieldPlusRepo.siteCoords(j.site_id!).catch(() => null);
        const site = s?.lat != null && s.lng != null ? { lat: s.lat, lng: s.lng } : null;
        const prompt = geofencePrompt(p, site, running === j.id);
        const key = `${prompt}-${j.id}`;
        if (!prompt || asked.current.has(key)) continue;
        asked.current.add(key);
        toast(prompt === "start" ? `You're at job #${j.job_no} — start it?` : `Leaving job #${j.job_no} — stop your timer?`, {
          description: j.title, duration: 60_000,
          action: { label: prompt === "start" ? "Open & start" : "Open job", onClick: () => navigate({ to: "/jobs/$id", params: { id: j.id } }) },
        });
        break;
      }
    }
    void tick();
    const t = setInterval(tick, 120_000);
    return () => { stop = true; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, sig]);
  return null;
}

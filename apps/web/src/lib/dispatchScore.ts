// Smart dispatch suggestion (pure, tested): rank technicians for a job.
import { distanceKm } from "@/lib/location";

export type Tech = { id: string; name: string; pos: { lat: number; lng: number } | null; busyMinutes: number; licenceOk: boolean; skills?: string[] };
export type Suggestion = { id: string; name: string; score: number; km: number | null; reasons: string[] };

/** Lower score is better. Expired licences are excluded; distance and workload dominate. */
export function rankTechs(techs: Tech[], site: { lat: number; lng: number } | null, needSkill?: string | null): Suggestion[] {
  return techs
    .filter((t) => t.licenceOk)
    .map((t) => {
      const km = site && t.pos ? distanceKm(t.pos, site) : null;
      const reasons: string[] = [];
      let score = (km ?? 25) * 2 + t.busyMinutes / 30;
      if (km != null) reasons.push(`${km.toFixed(1)} km away`);
      reasons.push(t.busyMinutes ? `${Math.round(t.busyMinutes / 60 * 10) / 10} h booked` : "free all day");
      if (needSkill) { if (t.skills?.includes(needSkill)) { score -= 10; reasons.push(`does ${needSkill}`); } else score += 15; }
      return { id: t.id, name: t.name, score: Math.round(score * 10) / 10, km, reasons };
    })
    .sort((a, b) => a.score - b.score);
}

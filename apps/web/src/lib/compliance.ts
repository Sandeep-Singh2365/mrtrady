// Pure trade-compliance rules (tested). Values follow common Australian pesticide label guidance.

/** Spraying is not advised above this wind speed or during rain. */
export const MAX_SPRAY_WIND_KMH = 15;

export function sprayWarnings(w: { wind_kmh: number; rain_mm: number; temp_c?: number }): string[] {
  const out: string[] = [];
  if (w.wind_kmh > MAX_SPRAY_WIND_KMH) out.push(`Wind ${Math.round(w.wind_kmh)} km/h is above ${MAX_SPRAY_WIND_KMH} km/h — do not spray outdoors`);
  if (w.rain_mm > 0) out.push("Rain now — outdoor chemical application not advised");
  if (w.temp_c != null && w.temp_c > 35) out.push("Over 35°C — risk of evaporation and drift");
  return out;
}

/** How much concentrate for a tank: label rate (mL per L) × tank litres. */
export function concentrateForTank(ratePerLitre: number, tankLitres: number) {
  return round(ratePerLitre * tankLitres, 2);
}

/** Dilution from a percentage: concentrate% → target% in a tank (C1V1 = C2V2). Returns concentrate litres and water litres. */
export function dilution(concentratePct: number, targetPct: number, tankLitres: number) {
  if (concentratePct <= 0 || targetPct <= 0 || targetPct > concentratePct) return null;
  const conc = (targetPct * tankLitres) / concentratePct;
  return { concentrate: round(conc, 3), water: round(tankLitres - conc, 3) };
}

/** Spray mix needed for an area at an application rate (L per 100 m²). */
export function mixForArea(areaM2: number, litresPer100m2: number) {
  return round((areaM2 / 100) * litresPer100m2, 2);
}

/** Active constituent applied (grams) given product g/L, product used (mL). */
export function activeApplied(gramsPerLitre: number, productMl: number) {
  return round((gramsPerLitre * productMl) / 1000, 2);
}

/** Days until a licence expires (negative once expired). */
export function daysToExpiry(expires: string | null, today: Date = new Date()) {
  if (!expires) return null;
  const e = new Date(`${expires}T00:00:00`);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((e.getTime() - t.getTime()) / 86400000);
}

export function licenceState(expires: string | null, today?: Date): "none" | "ok" | "due" | "expired" {
  const d = daysToExpiry(expires, today);
  if (d == null) return "none";
  if (d < 0) return "expired";
  return d <= 30 ? "due" : "ok";
}

/** Labour billed after rounding UP to the business billing increment (mirrors SQL invoice_job). */
export function billableHours(minutes: number, incrementMin = 15) {
  if (minutes <= 0) return 0;
  const inc = Math.max(1, incrementMin);
  return round((Math.ceil(minutes / inc) * inc) / 60, 2);
}

/** Support access is open only while the owner's grant is in the future. */
export function supportAccessOpen(until: string | null, now: Date = new Date()) {
  return !!until && new Date(until).getTime() > now.getTime();
}

function round(n: number, dp: number) { const f = 10 ** dp; return Math.round(n * f) / f; }

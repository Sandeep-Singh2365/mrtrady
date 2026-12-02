// Report date ranges (pure, tested). AU/NZ financial year starts 1 July (AU) / 1 April (NZ).
export type RangeKey = "this_month" | "last_month" | "quarter" | "fy" | "last_12" | "custom";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function rangeFor(key: RangeKey, now = new Date(), country: "AU" | "NZ" = "AU", custom?: { from: string; to: string }): { from: string; to: string } {
  const y = now.getFullYear(), m = now.getMonth();
  switch (key) {
    case "this_month": return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) };
    case "last_month": return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case "quarter": { const q = Math.floor(m / 3) * 3; return { from: iso(new Date(y, q, 1)), to: iso(new Date(y, q + 3, 0)) }; }
    case "fy": { const start = country === "NZ" ? 3 : 6; const fy = m >= start ? y : y - 1; return { from: iso(new Date(fy, start, 1)), to: iso(new Date(fy + 1, start, 0)) }; }
    case "custom": return custom ?? rangeFor("last_12", now);
    default: return { from: iso(new Date(y, m - 11, 1)), to: iso(new Date(y, m + 1, 0)) };
  }
}

/** Every month (yyyy-MM) between two dates, so the chart shows empty months too. */
export function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  const [fy, fm] = from.split("-").map(Number) as [number, number];
  const [ty, tm] = to.split("-").map(Number) as [number, number];
  for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, m = 1) : m++) out.push(`${y}-${String(m).padStart(2, "0")}`);
  return out.slice(-36);
}

import { describe, it, expect } from "vitest";
import { sprayWarnings, dilution, concentrateForTank, mixForArea, activeApplied, licenceState, billableHours, supportAccessOpen } from "./compliance";

describe("wind warning", () => {
  it("warns above 15 km/h", () => { expect(sprayWarnings({ wind_kmh: 16, rain_mm: 0 })).toHaveLength(1); });
  it("no warning at exactly 15 km/h and dry", () => { expect(sprayWarnings({ wind_kmh: 15, rain_mm: 0 })).toEqual([]); });
  it("warns when raining", () => { expect(sprayWarnings({ wind_kmh: 5, rain_mm: 0.4 })[0]).toMatch(/Rain/); });
});

describe("dilution maths", () => {
  it("C1V1=C2V2: 10% to 0.5% in a 100 L tank needs 5 L concentrate", () => { expect(dilution(10, 0.5, 100)).toEqual({ concentrate: 5, water: 95 }); });
  it("target stronger than concentrate is impossible", () => { expect(dilution(1, 2, 10)).toBeNull(); });
  it("label 2.5 mL/L in 15 L tank = 37.5 mL", () => { expect(concentrateForTank(2.5, 15)).toBe(37.5); });
  it("5 L per 100 m² over 250 m² = 12.5 L", () => { expect(mixForArea(250, 5)).toBe(12.5); });
  it("100 g/L product, 50 mL used = 5 g active", () => { expect(activeApplied(100, 50)).toBe(5); });
});

describe("licence expiry", () => {
  const today = new Date(2026, 10, 22);
  it("30 days out is due", () => { expect(licenceState("2026-12-22", today)).toBe("due"); });
  it("31 days out is ok", () => { expect(licenceState("2026-12-23", today)).toBe("ok"); });
  it("yesterday is expired", () => { expect(licenceState("2026-11-21", today)).toBe("expired"); });
});

describe("labour billing increment", () => {
  it("1h 46m at 15-min increments bills 2h", () => { expect(billableHours(106, 15)).toBe(2); });
  it("61m at 30-min increments bills 1.5h", () => { expect(billableHours(61, 30)).toBe(1.5); });
  it("exactly 60m bills 1h", () => { expect(billableHours(60, 15)).toBe(1); });
});

describe("support access", () => {
  const now = new Date("2026-11-22T06:00:00Z");
  it("closed with no grant", () => { expect(supportAccessOpen(null, now)).toBe(false); });
  it("closed once expired", () => { expect(supportAccessOpen("2026-11-22T05:59:00Z", now)).toBe(false); });
  it("open while grant is in the future", () => { expect(supportAccessOpen("2026-11-23T06:00:00Z", now)).toBe(true); });
});

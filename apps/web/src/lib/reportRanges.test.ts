import { describe, expect, it } from "vitest";
import { monthsBetween, rangeFor } from "./reportRanges";

describe("report ranges", () => {
  const now = new Date(2026, 10, 26); // 26 Nov 2026
  it("this month is 1–30 Nov", () => expect(rangeFor("this_month", now)).toEqual({ from: "2026-11-01", to: "2026-11-30" }));
  it("last month is October", () => expect(rangeFor("last_month", now)).toEqual({ from: "2026-10-01", to: "2026-10-31" }));
  it("AU financial year starts 1 July", () => expect(rangeFor("fy", now, "AU")).toEqual({ from: "2026-07-01", to: "2027-06-30" }));
  it("NZ financial year starts 1 April", () => expect(rangeFor("fy", now, "NZ")).toEqual({ from: "2026-04-01", to: "2027-03-31" }));
  it("last 12 months covers Dec–Nov", () => expect(rangeFor("last_12", now)).toEqual({ from: "2025-12-01", to: "2026-11-30" }));
  it("lists every month in between", () => expect(monthsBetween("2025-12-01", "2026-02-28")).toEqual(["2025-12", "2026-01", "2026-02"]));
});

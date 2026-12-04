import { describe, expect, it } from "vitest";
import { inTimeZone, isTimeZone } from "./local-time";
import { whenRange } from "./quickRanges";

describe("local time", () => {
  it("validates timezones", () => {
    expect(isTimeZone("Australia/Brisbane")).toBe(true);
    expect(isTimeZone("Nowhere/Else")).toBe(false);
    expect(isTimeZone(5)).toBe(false);
  });
  it("whenRange uses the user's calendar day, wherever the server runs", () => {
    // 2026-12-04 09:30 in Brisbane is 2026-12-03 23:30 UTC.
    const now = inTimeZone(new Date("2026-12-03T23:30:00Z"), "Australia/Brisbane");
    const today = whenRange("today", now);
    expect(new Date(today.from!.getTime()).toISOString()).toBe("2026-12-03T14:00:00.000Z");
    expect(new Date(today.to!.getTime()).toISOString()).toBe("2026-12-04T14:00:00.000Z");
    const week = whenRange("week", now);   // Monday 2026-11-30 .. Monday 2026-12-07
    expect(new Date(week.from!.getTime()).toISOString()).toBe("2026-11-29T14:00:00.000Z");
    expect(new Date(week.to!.getTime()).toISOString()).toBe("2026-12-06T14:00:00.000Z");
  });
  it("handles daylight saving (Sydney)", () => {
    const now = inTimeZone(new Date("2026-10-04T01:00:00Z"), "Australia/Sydney"); // DST starts 4 Oct 2026
    const t = whenRange("today", now);
    expect(new Date(t.from!.getTime()).toISOString()).toBe("2026-10-03T14:00:00.000Z");
    expect(new Date(t.to!.getTime()).toISOString()).toBe("2026-10-04T13:00:00.000Z");
  });
});

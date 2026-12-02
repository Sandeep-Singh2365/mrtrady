import { describe, it, expect } from "vitest";
import { schedulePresets, toLocalInput } from "./schedulePresets";

describe("schedule presets", () => {
  it("offers Today 9am only before 9am", () => {
    const early = schedulePresets(new Date(2026, 10, 23, 7, 30));
    expect(early.map((p) => p.label)).toContain("Today 9am");
    const late = schedulePresets(new Date(2026, 10, 23, 14, 0));
    expect(late.map((p) => p.label)).not.toContain("Today 9am");
  });
  it("Next Monday from a Monday is 7 days later at 8am", () => {
    const mon = new Date(2026, 10, 23, 10, 0); // Mon 23 Nov 2026
    const p = schedulePresets(mon).find((x) => x.label === "Next Monday")!;
    expect(toLocalInput(p.at)).toBe("2026-11-30T08:00");
  });
});

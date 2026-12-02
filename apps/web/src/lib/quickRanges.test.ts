import { describe, expect, it } from "vitest";
import { nextSort, parseSort, whenRange } from "./quickRanges";

const now = new Date(2026, 10, 26, 15); // Thu 26 Nov 2026
describe("quick date filters", () => {
  it("today is 26 Nov only", () => { const r = whenRange("today", now); expect(r.from).toEqual(new Date(2026, 10, 26)); expect(r.to).toEqual(new Date(2026, 10, 27)); });
  it("tomorrow is 27 Nov", () => expect(whenRange("tomorrow", now).from).toEqual(new Date(2026, 10, 27)));
  it("this week runs Monday 23 to Monday 30", () => { const r = whenRange("week", now); expect(r.from).toEqual(new Date(2026, 10, 23)); expect(r.to).toEqual(new Date(2026, 10, 30)); });
  it("next week starts Monday 30 Nov", () => expect(whenRange("next_week", now).from).toEqual(new Date(2026, 10, 30)));
  it("overdue is anything before today", () => expect(whenRange("overdue", now)).toEqual({ to: new Date(2026, 10, 26) }));
});
describe("column sorting", () => {
  it("cycles asc → desc → off", () => {
    const a = nextSort(undefined, "title"); expect(a).toEqual({ col: "title", dir: "asc" });
    const b = nextSort(a, "title"); expect(b).toEqual({ col: "title", dir: "desc" });
    expect(nextSort(b, "title")).toBeUndefined();
  });
  it("reads url sort", () => expect(parseSort("scheduled_start:desc")).toEqual({ col: "scheduled_start", dir: "desc" }));
});

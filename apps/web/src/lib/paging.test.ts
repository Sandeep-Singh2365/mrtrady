import { describe, expect, it } from "vitest";
import { pageRange, readPage, searchTerm } from "./paging";

describe("server pagination", () => {
  it("requests exactly 50 records and moves to the next non-overlapping range", () => {
    expect(pageRange(1)).toEqual({ from: 0, to: 49 });
    expect(pageRange(2)).toEqual({ from: 50, to: 99 });
    expect(pageRange(-3)).toEqual({ from: 0, to: 49 });
  });
  it("keeps the server count rather than the visible page length", async () => {
    expect(await readPage(Promise.resolve({ data: [{ id: "one" }], count: 201, error: null }))).toEqual({ rows: [{ id: "one" }], total: 201 });
  });
  it("surfaces a failed page instead of pretending the list is empty", async () => {
    await expect(readPage(Promise.resolve({ data: null, count: null, error: { message: "Not allowed" } }))).rejects.toThrow("Not allowed");
  });
  it("does not let search text add filter operators", () => {
    expect(searchTerm('Smith,archived.eq.true%')).toBe("Smith archived.eq.true");
  });
});
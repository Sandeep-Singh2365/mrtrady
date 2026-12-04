import { describe, expect, it } from "vitest";
import { decodeWire, encodeWire, WireError } from "./wire";

const round = <T>(v: T) => decodeWire<T>(encodeWire(v));

describe("wire format", () => {
  it("keeps dates, sets, maps and undefined arguments", () => {
    const d = new Date("2026-12-04T00:00:00.000Z");
    const out = round([d, undefined, 20, new Set(["a"]), new Map([["k", 1]]), { x: undefined, y: null }]);
    expect(out[0]).toBeInstanceOf(Date);
    expect((out[0] as Date).getTime()).toBe(d.getTime());
    expect(out.length).toBe(6);
    expect(out[1]).toBeUndefined();
    expect(out[3]).toEqual(new Set(["a"]));
    expect(out[4]).toEqual(new Map([["k", 1]]));
    expect(out[5]).toEqual({ y: null });
  });
  it("carries errors with their message and database fields", () => {
    const e = Object.assign(new Error("duplicate key"), { code: "23505", details: "Key exists", name: "PostgrestError" });
    const out = round({ data: null, error: e }) as { error: WireError };
    expect(out.error).toBeInstanceOf(Error);
    expect(out.error.message).toBe("duplicate key");
    expect(out.error.code).toBe("23505");
    expect(out.error.name).toBe("PostgrestError");
  });
  it("leaves plain database error objects as plain objects", () => {
    expect(round({ error: { message: "x", code: "1" } })).toEqual({ error: { message: "x", code: "1" } });
  });
  it("refuses functions and circular values", () => {
    expect(() => encodeWire({ f: () => 1 })).toThrow();
    const a: Record<string, unknown> = {}; a["self"] = a;
    expect(() => encodeWire(a)).toThrow();
  });
  it("allows the same object twice (not circular)", () => {
    const x = { id: 1 };
    expect(round([x, x])).toEqual([{ id: 1 }, { id: 1 }]);
  });
});

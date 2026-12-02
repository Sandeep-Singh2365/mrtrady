import { describe, it, expect } from "vitest";
import { resolveWorkMode } from "./auth";

describe("resolveWorkMode", () => {
  it("owner-set mode wins", () => { expect(resolveWorkMode("owner", "field")).toBe("field"); expect(resolveWorkMode("staff", "both")).toBe("both"); });
  it("office roles default to both", () => { expect(resolveWorkMode("office", null)).toBe("both"); });
  it("field staff default to field only", () => { expect(resolveWorkMode("staff", null)).toBe("field"); });
});

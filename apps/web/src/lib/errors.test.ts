import { describe, expect, it } from "vitest";
import { friendlyError } from "./errors";

describe("friendlyError", () => {
  it("read-only business", () => expect(friendlyError({ code: "42501", message: 'new row violates row-level security policy "Tenant isolation" for table "jobs"' }).kind).toBe("readonly"));
  it("plan-locked feature", () => expect(friendlyError({ message: 'new row violates row-level security policy "Plan feature insert"' }).kind).toBe("plan"));
  it("duplicate", () => expect(friendlyError({ code: "23505", message: "duplicate key value violates unique constraint" }).kind).toBe("duplicate"));
  it("check constraint", () => expect(friendlyError({ code: "23514", message: "violates check constraint x" }).kind).toBe("invalid"));
  it("not found", () => expect(friendlyError({ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" }).kind).toBe("notFound"));
  it("other permission", () => expect(friendlyError({ code: "42501", message: "permission denied for table x" }).kind).toBe("permission"));
  it("hides technical text", () => expect(friendlyError({ message: 'column "foo" does not exist' }).message).toBe("Something went wrong. Please try again."));
  it("keeps our own plain messages", () => expect(friendlyError(new Error("Pick a client first")).message).toBe("Pick a client first"));
});

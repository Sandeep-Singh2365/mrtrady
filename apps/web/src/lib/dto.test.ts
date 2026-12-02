import { describe, expect, it } from "vitest";
import { clientInput, jobInput, parse } from "./dto";

describe("DTO validation", () => {
  it("turns empty foreign keys into null", () => expect(parse(jobInput, { title: "Fix tap", client_id: "", site_id: "" })).toMatchObject({ client_id: null, site_id: null }));
  it("requires a job title", () => expect(() => parse(jobInput, { title: " " })).toThrow("Give the job a title"));
  it("rejects a non-uuid client", () => expect(() => parse(jobInput, { title: "x", client_id: "abc" })).toThrow("Pick a valid record"));
  it("validates client email", () => expect(() => parse(clientInput, { name: "A", email: "nope" })).toThrow("Enter a valid email"));
});

describe("record ids from the database", () => {
  it("accepts seeded ids like Greenleaf's 22222222-… that strict RFC checks reject", async () => {
    const { docInput, jobInput, parse } = await import("@/lib/dto");
    expect(parse(docInput, { client_id: "22222222-2222-2222-2222-222222222222" }).client_id).toBe("22222222-2222-2222-2222-222222222222");
    expect(parse(jobInput, { title: "Fix tap", client_id: "11111111-1111-1111-1111-111111111111", site_id: "aaaaaaa2-0000-0000-0000-000000000001" }).site_id).toBe("aaaaaaa2-0000-0000-0000-000000000001");
  });
  it("still rejects text that isn't a record id", async () => {
    const { docInput, parse } = await import("@/lib/dto");
    expect(() => parse(docInput, { client_id: "Greenleaf Property Group" })).toThrow("Choose a client");
  });
});

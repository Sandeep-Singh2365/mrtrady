import { describe, expect, it } from "vitest";
import { jobEmailAnswer, normaliseEmail, phoneDigits, quoteAnswer, quoteDraftFrom } from "./aiDrafts";

describe("quote drafts", () => {
  const catalog = [{ id: "i1", name: "Hot water system 250L", unit_price: 1890 }, { id: "i2", name: "Labour (hour)", unit_price: 110 }];
  it("matches catalog names case-insensitively and takes prices only from the catalog", () => {
    const answer = quoteAnswer.parse({
      title: " Replace HWS ", summary: "Old unit leaking.", questions: [" Check gas line ", ""],
      lines: [
        { description: "Supply new HWS", quantity: 1, catalog_item: "hot water system 250l " },
        { description: "Labour", quantity: 3, catalog_item: "Labour (hour)" },
        { description: "Dispose old unit", quantity: 1, catalog_item: "Made-up item" },
      ],
    });
    expect(quoteDraftFrom(answer, catalog)).toEqual({
      title: "Replace HWS", summary: "Old unit leaking.", questions: ["Check gas line"],
      lines: [
        { description: "Supply new HWS", quantity: 1, itemId: "i1", unitPrice: 1890 },
        { description: "Labour", quantity: 3, itemId: "i2", unitPrice: 110 },
        { description: "Dispose old unit", quantity: 1, itemId: null, unitPrice: null },
      ],
    });
  });
  it("rejects zero or negative quantities", () => {
    expect(quoteAnswer.safeParse({ title: "t", summary: "s", questions: [], lines: [{ description: "d", quantity: 0, catalog_item: null }] }).success).toBe(false);
  });
});

describe("email job answers", () => {
  it("require every field, with null for unknowns", () => {
    const ok = { is_job_request: true, client: { name: "Sam", email: null, phone: null, company: null }, site_address: null, title: "Leak", description: "Tap leaking", urgency: "soon", preferred_times: [] };
    expect(jobEmailAnswer.safeParse(ok).success).toBe(true);
    expect(jobEmailAnswer.safeParse({ ...ok, urgency: "tomorrow" }).success).toBe(false);
  });
  it("normalise sender addresses and phone numbers the way client matching needs", () => {
    expect(normaliseEmail('"Sam Lee" <Sam.Lee@Example.com.au>')).toBe("sam.lee@example.com.au");
    expect(normaliseEmail("no address here")).toBeNull();
    expect(phoneDigits("+61 412 345 678")).toBe("412345678");
    expect(phoneDigits("0412 345 678")).toBe("412345678");
    expect(phoneDigits("12345")).toBeNull();
  });
});

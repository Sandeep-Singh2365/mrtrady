import { describe, expect, it } from "vitest";
import { discountFrom, pricingSummary } from "@mrtrady/domain/money";

describe("job pricing", () => {
  it("10% off $200 is $20", () => expect(discountFrom(200, "percent", 10)).toBe(20));
  it("custom $ discount is used as entered", () => expect(discountFrom(200, "amount", 35)).toBe(35));
  it("discount can't exceed the subtotal", () => {
    expect(discountFrom(100, "amount", 150)).toBe(100);
    expect(discountFrom(100, "percent", 150)).toBe(100);
  });
  it("GST is charged after the discount", () => {
    const s = pricingSummary([{ qty: 2, unit_price: 100 }], 10, "percent", 10);
    expect(s).toMatchObject({ subtotal: 200, discount: 20, tax: 18, total: 198 });
  });
  it("deposit reduces the balance due", () => {
    expect(pricingSummary([{ qty: 1, unit_price: 100 }], 10, "amount", 0, 50).balance).toBe(60);
  });
  it("balance never goes below zero", () => {
    expect(pricingSummary([{ qty: 1, unit_price: 100 }], 10, "amount", 0, 500).balance).toBe(0);
  });
});

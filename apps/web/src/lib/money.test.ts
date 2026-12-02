import { describe, expect, it } from "vitest";
import { calcTotals, canMove } from "./money";

describe("calcTotals", () => {
  it("adds tax at the given rate", () => {
    expect(calcTotals([{ qty: 2, unit_price: 95 }, { qty: 1, unit_price: 80 }], 10)).toMatchObject({
      subtotal: 270,
      tax: 27,
      total: 297,
    });
  });
  it("rounds to cents", () => {
    expect(calcTotals([{ qty: 3, unit_price: 12.5 }], 10).total).toBe(41.25);
  });
});

describe("job pipeline", () => {
  it("cannot mark a quote as paid directly", () => {
    expect(canMove("quote", "paid")).toBe(false);
  });
  it("completed jobs can be invoiced", () => {
    expect(canMove("completed", "invoiced")).toBe(true);
  });
});

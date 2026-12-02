import { describe, expect, it } from "vitest";
import { abaFile, autoBadges, awardPay, memberPrice, parsePriceFile, progressClaim, safetyPassed, sellFromCost } from "./phase5";

describe("progress claims", () => {
  it("holds 5% retention and subtracts earlier claims", () => {
    const r = progressClaim({ stages: [{ value: 10000, pct_complete: 100 }, { value: 10000, pct_complete: 50 }], variationsApproved: 1000, retentionPct: 5, previouslyClaimed: 5000, contractValue: 20000 });
    expect(r).toEqual({ gross: 16000, retention: 800, thisClaim: 10200 });
  });
});

describe("award pay", () => {
  it("weekday 10h: 7.6 ordinary, 2 at 1.5x, 0.4 at 2x", () => {
    const r = awardPay({ start: new Date(2026, 9, 19, 7), hours: 10 }, { baseRate: 40 });
    expect([r.ordinary, r.ot15, r.ot2, r.gross]).toEqual([7.6, 2, 0.4, 456]);
  });
  it("Sunday is all double time", () => {
    expect(awardPay({ start: new Date(2026, 9, 18, 7), hours: 4 }, { baseRate: 40 }).gross).toBe(320);
  });
  it("apprentice gets 60% of base", () => {
    expect(awardPay({ start: new Date(2026, 9, 19, 7), hours: 1 }, { baseRate: 40, apprentice: true }).rate).toBe(24);
  });
});

describe("ABA file", () => {
  it("every line is 120 chars and totals match", () => {
    const f = abaFile({ bank: "CBA", userName: "Mr Trady", userId: "123456", description: "Bills", date: new Date(2026, 9, 20), fromBsb: "062000", fromAccount: "12345678", fromName: "Mr Trady", payees: [{ bsb: "063000", account: "11112222", name: "Reece", amount: 123.45, reference: "INV1" }] });
    const lines = f.split("\r\n").slice(0, -1);
    expect(lines.every((l) => l.length === 120)).toBe(true);
    expect(lines[2]!.slice(20, 30)).toBe("0000012345");
  });
});

describe("price files", () => {
  it("reads Reece-style headers and applies markup", () => {
    const rows = parsePriceFile('Product Code,Description,Nett Price\nABC1,"Tap, chrome",$10.00');
    expect(rows).toEqual([{ code: "ABC1", name: "Tap, chrome", cost: 10 }]);
    expect(sellFromCost(10, 30)).toBe(13);
  });
});

describe("rules", () => {
  it("auto badges", () => {
    expect(autoBadges({ clientTags: ["VIP"], overdueDays: 31, quoteSentHoursAgo: 50, quoteViewed: false, hazards: "dog" })).toHaveLength(4);
  });
  it("member discount", () => expect(memberPrice(200, 10)).toBe(180));
  it("hazard needs controls before check-in", () => {
    const a = { stop: true, hazards: true, ppe: true, isolate: true, safe: true };
    expect(safetyPassed(a, "")).toBe(false);
    expect(safetyPassed(a, "Dog secured")).toBe(true);
  });
});

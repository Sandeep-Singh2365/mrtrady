import { describe, expect, it } from "vitest";
import { bulkRecipients, callbackRate, hasTag, inWarranty, membershipBilling, normalizeTags, nps } from "./phase5b";

describe("phase 5 finish rules", () => {
  it("NPS: 5 stars promote, 4 passive, 1-3 detract", () => {
    expect(nps([5, 5, 4, 2])).toMatchObject({ score: 25, promoters: 2, passives: 1, detractors: 1 });
    expect(nps([]).score).toBe(0);
  });
  it("callback rate counts originals that had a return visit", () => {
    expect(callbackRate([
      { id: "a", callback_of: null, status: "completed" },
      { id: "b", callback_of: null, status: "paid" },
      { id: "c", callback_of: "a", status: "work_order" },
    ])).toBe(50);
  });
  it("warranty lasts through the end date", () => {
    expect(inWarranty("2026-01-10", new Date("2026-01-10T15:00:00"))).toBe(true);
    expect(inWarranty("2026-01-10", new Date("2026-01-11T09:00:00"))).toBe(false);
  });
  it("tags are trimmed and de-duplicated ignoring case", () => {
    expect(normalizeTags([" VIP", "vip", "", "Strata "])).toEqual(["VIP", "Strata"]);
    expect(hasTag(["VIP"], "vip")).toBe(true);
    expect(hasTag([], undefined)).toBe(true);
  });
  it("bulk messages skip clients without that contact", () => {
    const r = bulkRecipients([{ id: "1", email: "a@x.com", phone: null }, { id: "2", email: null, phone: "0400" }, { id: "1", email: "a@x.com", phone: null }], "email");
    expect(r).toEqual([{ client_id: "1", to: "a@x.com" }]);
  });
  it("membership billing in cents with month/year interval", () => {
    expect(membershipBilling("29.90", "month")).toEqual({ unit_amount: 2990, interval: "month" });
    expect(membershipBilling(199, "year").interval).toBe("year");
    expect(() => membershipBilling(0, "month")).toThrow();
  });
});

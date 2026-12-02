import { describe, expect, it } from "vitest";
import { cheapestPlanWith, featureForPath, groupPrice, resolveFeature } from "./entitlements";
import { resolvePerm } from "./permissions";

const pro = { id: "pro", monthly_price: 79, yearly_price: 790, extra_seat_price: 15, multi_business_discount_pct: 30 };
const starter = { id: "starter", monthly_price: 39, yearly_price: 390, extra_seat_price: 15, multi_business_discount_pct: 30 };

describe("plan features", () => {
  it("a feature not on the plan is locked", () => expect(resolveFeature("projects", ["accounting"])).toBe(false));
  it("a feature on the plan is open", () => expect(resolveFeature("projects", ["projects"])).toBe(true));
  it("platform override unlocks a single business", () => expect(resolveFeature("projects", [], [{ feature_key: "projects", enabled: true }])).toBe(true));
  it("expired override no longer applies", () => expect(resolveFeature("projects", [], [{ feature_key: "projects", enabled: true, expires_at: "2020-01-01" }])).toBe(false));
  it("override can also lock a feature on a free account", () => expect(resolveFeature("projects", [], [{ feature_key: "projects", enabled: false }], true)).toBe(false));
  it("free accounts get everything", () => expect(resolveFeature("payroll", [], [], true)).toBe(true));
  it("pages map to their feature, including sub-pages", () => {
    const f = [{ key: "inventory", name: "", routes: ["/inventory", "/purchase-orders"] }];
    expect(featureForPath("/purchase-orders", f)).toBe("inventory");
    expect(featureForPath("/jobs", f)).toBeNull();
  });
  it("cheapest plan that includes a feature", () => {
    const plans = [{ id: "business", name: "Business", monthly_price: 149 }, { id: "pro", name: "Pro", monthly_price: 79 }];
    expect(cheapestPlanWith("x", plans, [{ plan_id: "business", feature_key: "x" }, { plan_id: "pro", feature_key: "x" }])?.id).toBe("pro");
  });
});

describe("multi-business pricing", () => {
  it("first business full price, second 30% off", () => expect(groupPrice([{ plan: pro }, { plan: starter }], "month")).toBe(79 + 39 * 0.7));
  it("the dearest business pays full price whatever the order", () => expect(groupPrice([{ plan: starter }, { plan: pro }], "month")).toBe(106.3));
  it("yearly extra seats are 10 months", () => expect(groupPrice([{ plan: pro, extraSeats: 1 }], "year")).toBe(940));
});

describe("custom roles", () => {
  it("custom role uses its own setting", () => expect(resolvePerm("custom:abc", "edit_quotes", [{ role: "custom:abc", perm: "edit_quotes", allowed: true }])).toBe(true));
  it("custom role falls back to base role default", () => {
    expect(resolvePerm("custom:abc", "accounting", [], [], "office")).toBe(true);
    expect(resolvePerm("custom:abc", "accounting", [], [], "staff")).toBe(false);
  });
  it("person exception beats the role", () => expect(resolvePerm("custom:abc", "edit_quotes", [{ role: "custom:abc", perm: "edit_quotes", allowed: true }], [{ perm: "edit_quotes", allowed: false }])).toBe(false));
  it("owners always allowed", () => expect(resolvePerm("owner", "delete_records")).toBe(true));
});

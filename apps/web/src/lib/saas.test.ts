import { describe, expect, it } from "vitest";
import { accessState, can, mrr, seatLimit, subscriptionPrice, type Plan } from "./saas";

const starter: Plan = { id: "starter", name: "Starter", monthly_price: 39, yearly_price: 390, included_seats: 1, extra_seat_price: 15 };
const pro: Plan = { id: "pro", name: "Pro", monthly_price: 79, yearly_price: 790, included_seats: 5, extra_seat_price: 15 };
const business: Plan = { id: "business", name: "Business", monthly_price: 149, yearly_price: 1490, included_seats: 15, extra_seat_price: 15 };
const now = new Date("2026-10-21T00:00:00Z");

describe("plan prices", () => {
  it("Starter is $39 a month", () => expect(subscriptionPrice(starter, "month")).toBe(39));
  it("Pro is $79 a month", () => expect(subscriptionPrice(pro, "month")).toBe(79));
  it("Business is $149 a month", () => expect(subscriptionPrice(business, "month")).toBe(149));
  it("yearly gives 2 months free", () => expect(subscriptionPrice(pro, "year")).toBe(790));
  it("extra users are $15 a month each", () => expect(subscriptionPrice(pro, "month", 2)).toBe(109));
  it("coupon takes a percentage off", () => expect(subscriptionPrice(pro, "month", 0, 50)).toBe(39.5));
});

describe("seats", () => {
  it("Starter includes 1 user", () => expect(seatLimit(starter, 0)).toBe(1));
  it("Pro includes 5 users plus extras", () => expect(seatLimit(pro, 3)).toBe(8));
  it("Business includes 15 users", () => expect(seatLimit(business, 0)).toBe(15));
});

describe("access", () => {
  it("trial lasts while days remain", () => {
    const a = accessState({ status: "trialing", trial_ends_at: "2026-10-25T00:00:00Z", current_period_end: null, extra_seats: 0, billing_interval: "month" }, { now });
    expect(a).toEqual({ writable: true, state: "trial", daysLeft: 4 });
  });
  it("expired trial is read-only", () => {
    expect(accessState({ status: "trialing", trial_ends_at: "2026-10-20T00:00:00Z", current_period_end: null, extra_seats: 0, billing_interval: "month" }, { now }).writable).toBe(false);
  });
  it("failed payment gets a 7 day grace period", () => {
    const sub = { status: "past_due", trial_ends_at: null, current_period_end: "2026-10-16T00:00:00Z", extra_seats: 0, billing_interval: "month" };
    expect(accessState(sub, { now }).state).toBe("grace");
    expect(accessState(sub, { now: new Date("2026-10-24T00:00:00Z") }).writable).toBe(false);
  });
  it("suspended businesses cannot write even if comped", () => expect(accessState(null, { suspended: true, comped: true }).writable).toBe(false));
});

describe("roles", () => {
  it("only owners manage billing", () => { expect(can.manageBilling("owner")).toBe(true); expect(can.manageBilling("admin")).toBe(false); });
  it("office can invite staff but not admins", () => { expect(can.inviteRole("office", "staff")).toBe(true); expect(can.inviteRole("office", "admin")).toBe(false); });
  it("nobody can invite an owner", () => expect(can.inviteRole("owner", "owner")).toBe(false));
  it("field staff cannot see office data", () => expect(can.officeData("staff")).toBe(false));
});

describe("MRR", () => {
  it("counts active paid plans, yearly as /12, skips trials and comped", () => {
    const rows = [
      { plan_id: "pro", sub_status: "active", billing_interval: "month", extra_seats: 0, comped: false },
      { plan_id: "business", sub_status: "active", billing_interval: "year", extra_seats: 0, comped: false },
      { plan_id: "pro", sub_status: "trialing", billing_interval: "month", extra_seats: 0, comped: false },
      { plan_id: "pro", sub_status: "active", billing_interval: "month", extra_seats: 0, comped: true },
    ];
    expect(mrr(rows, [starter, pro, business])).toBe(203.17);
  });
});

import { paddleToSub, orgFilePath, resolveBranding } from "./saas";
describe("payment provider mapping", () => {
  it("maps paid Pro yearly with 2 extra users", () => {
    expect(paddleToSub("active", [{ id: "pro_yearly", qty: 1 }, { id: "extra_user_yearly", qty: 2 }])).toEqual({ status: "active", planId: "pro", interval: "year", extraSeats: 2 });
  });
  it("failed payment becomes past_due (grace period)", () => {
    expect(paddleToSub("past_due", [{ id: "starter_monthly", qty: 1 }]).status).toBe("past_due");
  });
  it("cancelled becomes canceled (read-only)", () => {
    expect(paddleToSub("canceled", []).status).toBe("canceled");
  });
});
describe("per-business files", () => {
  it("prefixes the business folder once", () => {
    expect(orgFilePath("org1", "job/a.png")).toBe("org1/job/a.png");
    expect(orgFilePath("org1", "org1/job/a.png")).toBe("org1/job/a.png");
  });
});
describe("division branding", () => {
  it("uses division values and falls back to business", () => {
    expect(resolveBranding({ name: "Biz", abn: "1", color: "#000" }, { name: "Div", abn: "" })).toEqual({ name: "Div", abn: "1", color: "#000" });
  });
});

import { billableOrgs as _billableOrgs } from "./saas";
describe("billableOrgs (subscription binding)", () => {
  const mem = [
    { org_id: "a", user_id: "u", role: "owner", active: true },
    { org_id: "b", user_id: "u", role: "staff", active: true },
    { org_id: "c", user_id: "u", role: "admin", active: false },
    { org_id: "d", user_id: "u", role: "owner", active: true, support: true },
    { org_id: "e", user_id: "u", role: "admin", active: true },
  ];
  it("accepts only businesses the payer actively owns or administers", () => {
    expect(_billableOrgs({ userId: "u", orgId: "a", orgIds: ["b", "c", "d", "e", "x"] }, mem)).toEqual(["a", "e"]);
  });
  it("rejects when no payer is given", () => {
    expect(_billableOrgs({ orgId: "a" }, mem)).toEqual([]);
  });
});

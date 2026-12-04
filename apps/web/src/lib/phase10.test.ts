import { describe, expect, it } from "vitest";
import { resolvePerm } from "./permissions";
import { clashes, criticalPath, moveTask, slip } from "./gantt";
import { mrr } from "@mrtrady/domain/saas";

describe("permissions", () => {
  it("owner and admin always allowed", () => {
    expect(resolvePerm("admin", "delete_records", [{ role: "admin", perm: "delete_records", allowed: false }])).toBe(true);
  });
  it("field staff cannot see other people's jobs by default", () => {
    expect(resolvePerm("staff", "see_all_jobs")).toBe(false);
  });
  it("business setting overrides the default", () => {
    expect(resolvePerm("staff", "see_prices", [{ role: "staff", perm: "see_prices", allowed: false }])).toBe(false);
  });
  it("a person override beats the role setting", () => {
    expect(resolvePerm("staff", "see_all_jobs", [{ role: "staff", perm: "see_all_jobs", allowed: false }], [{ perm: "see_all_jobs", allowed: true }])).toBe(true);
  });
});

describe("gantt", () => {
  const tasks = [
    { id: "a", start_date: "2026-01-01", end_date: "2026-01-05", depends_on: [], assignee: "u1" },
    { id: "b", start_date: "2026-01-06", end_date: "2026-01-08", depends_on: ["a"], assignee: "u1" },
    { id: "c", start_date: "2026-01-02", end_date: "2026-01-03", depends_on: [], assignee: "u2" },
  ];
  it("moving a task pushes its dependants to start the next day", () => {
    const out = moveTask(tasks, "a", "2026-01-03", "2026-01-07");
    const b = out.find((t) => t.id === "b")!;
    expect(b.start_date).toBe("2026-01-08");
    expect(b.end_date).toBe("2026-01-10");
  });
  it("critical path follows the longest chain", () => {
    expect(criticalPath(tasks)).toEqual(["a", "b"]);
  });
  it("flags the same person booked on overlapping days", () => {
    expect(clashes([...tasks, { id: "d", start_date: "2026-01-07", end_date: "2026-01-07", depends_on: [], assignee: "u1" }])).toEqual([["b", "d"]]);
  });
  it("slip counts days past the baseline finish", () => {
    expect(slip({ end_date: "2026-01-10", baseline_end: "2026-01-07" })).toBe(3);
  });
});

describe("demo businesses", () => {
  it("are left out of platform revenue", () => {
    const plans = [{ id: "pro", name: "Pro", monthly_price: 79, yearly_price: 790, included_seats: 5, extra_seat_price: 15 }];
    const row = { plan_id: "pro", sub_status: "active", billing_interval: "month", extra_seats: 0, comped: false };
    expect(mrr([row, { ...row, is_demo: true }], plans)).toBe(79);
  });
});

import { toXeroInvoice, toQboInvoice, toMyobInvoice } from "@mrtrady/domain/syncMap";
describe("accounting sync mapping", () => {
  const inv = { id: "abcdef12-0000", invoice_no: 42, issue_date: "2026-10-01", due_date: "2026-10-15", tax_rate: 10, discount: 10, prefix: "INV-" };
  const lines = [{ description: "Labour", qty: 2, unit_price: 100 }];
  it("Xero gets the invoice number, GST-exclusive lines and the discount applied", () => {
    const x = toXeroInvoice(inv, lines, "c1", {});
    expect(x.InvoiceNumber).toBe("INV-42");
    expect(x.LineItems[0]).toMatchObject({ UnitAmount: 90, AccountCode: "200", TaxType: "OUTPUT" });
  });
  it("GST-free invoices map to Xero's exempt tax type", () => {
    expect(toXeroInvoice({ ...inv, tax_rate: 0 }, lines, "c1", {}).LineItems[0]!.TaxType).toBe("EXEMPTOUTPUT");
  });
  it("QuickBooks line amount is qty x discounted price", () => {
    expect(toQboInvoice(inv, lines, "c1", {}).Line[0]!.Amount).toBe(180);
  });
  it("MYOB refuses to sync until accounts are chosen", () => {
    expect(() => toMyobInvoice(inv, lines, "c1", {})).toThrow();
  });
});

import { terminalChargeError } from "@mrtrady/domain/accounting";
describe("card terminal charge limits", () => {
  it("allows charging exactly the amount owed", () => expect(terminalChargeError(110, 110)).toBeNull());
  it("refuses charging more than is owed", () => expect(terminalChargeError(110.01, 110)).not.toBeNull());
  it("refuses a zero charge", () => expect(terminalChargeError(0, 110)).not.toBeNull());
});

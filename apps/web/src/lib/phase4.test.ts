import { describe, expect, it } from "vitest";
import { calcTotals, depositAmount, quoteActiveLines, quoteOptions } from "@mrtrady/domain/money";
import { invoiceBalance, jobProfit, readyToInvoice, timesheetHours } from "@mrtrady/domain/accounting";

describe("phase 4 rules", () => {
  it("discount comes off before tax", () => {
    expect(calcTotals([{ qty: 1, unit_price: 100 }], 10, 20)).toMatchObject({ discount: 20, tax: 8, total: 88 });
  });
  it("discount on invoice reduces balance", () => {
    expect(invoiceBalance([{ qty: 1, unit_price: 100 }], 10, [{ amount: 50 }], [], 20).balance).toBe(38);
  });
  const lines = [
    { qty: 1, unit_price: 50 },
    { qty: 1, unit_price: 100, option_name: "Good" },
    { qty: 1, unit_price: 200, option_name: "Better" },
    { qty: 1, unit_price: 30, optional: true, selected: false },
    { qty: 1, unit_price: 40, optional: true, selected: true },
  ];
  it("lists options", () => expect(quoteOptions(lines)).toEqual(["Good", "Better"]));
  it("chosen option + selected add-ons only", () => {
    expect(calcTotals(quoteActiveLines(lines, "Better"), 0).total).toBe(290);
    expect(calcTotals(quoteActiveLines(lines, null), 0).total).toBe(190);
  });
  it("deposit is a percentage of total", () => expect(depositAmount(1100, 25)).toBe(275));
  it("timesheet hours minus breaks", () => {
    expect(timesheetHours({ clock_in: "2026-01-01T08:00:00Z", clock_out: "2026-01-01T16:30:00Z", break_minutes: 30 })).toBe(8);
  });
  it("job profit and margin", () => expect(jobProfit(1000, 600)).toEqual({ profit: 400, margin: 40 }));
  it("batch invoicing picks completed, uninvoiced jobs", () => {
    const jobs = [{ id: "a", status: "completed" }, { id: "b", status: "completed" }, { id: "c", status: "in_progress" }];
    expect(readyToInvoice(jobs, new Set(["b"])).map((j) => j.id)).toEqual(["a"]);
  });
});

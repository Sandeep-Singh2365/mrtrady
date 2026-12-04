import { describe, expect, it } from "vitest";
import { agingBucket, invoiceBalance, nextRecurringDate, overdueReminderDue, profitAndLoss, renderTemplate, toCsv } from "./accounting";

describe("invoice balance", () => {
  const lines = [{ qty: 1, unit_price: 100 }];
  it("part payment leaves a balance", () => {
    const b = invoiceBalance(lines, 10, [{ amount: 50 }]);
    expect(b.balance).toBe(60);
    expect(b.fullyPaid).toBe(false);
  });
  it("payments plus credit notes clear the invoice", () => {
    const b = invoiceBalance(lines, 10, [{ amount: 100 }], [{ amount: 10 }]);
    expect(b.balance).toBe(0);
    expect(b.fullyPaid).toBe(true);
  });
});

describe("recurring jobs", () => {
  it("fortnightly is two weeks later", () => {
    expect(nextRecurringDate(new Date(2026, 0, 1), "week", 2).getDate()).toBe(15);
  });
  it("quarterly is three months later", () => {
    expect(nextRecurringDate(new Date(2026, 0, 31), "month", 3).getMonth()).toBe(3);
  });
});

describe("reminders", () => {
  it("sends overdue reminders on day 3, 7 and 14 only", () => {
    const due = new Date(2026, 0, 1);
    expect(overdueReminderDue(due, new Date(2026, 0, 4))).toBe(true);
    expect(overdueReminderDue(due, new Date(2026, 0, 8))).toBe(true);
    expect(overdueReminderDue(due, new Date(2026, 0, 15))).toBe(true);
    expect(overdueReminderDue(due, new Date(2026, 0, 5))).toBe(false);
  });
});

describe("reports", () => {
  it("ages a 45-day overdue invoice into 31-60", () => {
    expect(agingBucket(new Date(2026, 0, 1), new Date(2026, 1, 15))).toBe("31-60");
  });
  it("profit is income minus costs", () => {
    expect(profitAndLoss(1000, 350.5).profit).toBe(649.5);
  });
  it("fills template placeholders", () => {
    expect(renderTemplate("Hi {{client}} #{{job_no}}", { client: "Sam", job_no: 7 })).toBe("Hi Sam #7");
  });
  it("escapes commas in CSV", () => {
    expect(toCsv([{ a: "x,y", b: 1 }])).toBe('a,b\n"x,y",1');
  });
});

import { isLowStock } from "./accounting";
describe("inventory", () => {
  it("flags tracked items at the reorder level", () => {
    expect(isLowStock({ track_stock: true, stock_qty: 5, reorder_level: 5 })).toBe(true);
    expect(isLowStock({ track_stock: false, stock_qty: 0, reorder_level: 5 })).toBe(false);
  });
});

import { csvCell } from "./accounting";
describe("csv formula safety", () => {
  it("neutralises formula-looking text", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+61 400")).toBe("'+61 400");
    expect(csvCell("@sum")).toBe("'@sum");
  });
  it("leaves negative numbers alone", () => { expect(csvCell(-12.5)).toBe("-12.5"); });
});

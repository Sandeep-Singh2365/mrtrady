import { describe, expect, it } from "vitest";
import { basQuarters, basSummary, bpayRef, financialYear, tparRows, xeroInvoiceRows } from "./tax";

describe("financial year", () => {
  it("1 July starts the next FY", () => expect(financialYear(new Date("2026-07-01"))).toBe(2027));
  it("30 June ends the FY", () => expect(financialYear(new Date("2026-06-30"))).toBe(2026));
  it("Q1 is July to September", () => expect(basQuarters(2027)[0]).toEqual({ label: "Q1 Jul–Sep", from: "2026-07-01", to: "2026-09-30" }));
});

describe("BAS", () => {
  it("adds GST on sales and purchases, skipping void and out-of-period invoices", () => {
    const inv = [
      { issue_date: "2026-08-01", status: "sent", tax_rate: 10, invoice_lines: [{ qty: 1, unit_price: 1000 }] },
      { issue_date: "2026-08-02", status: "void", tax_rate: 10, invoice_lines: [{ qty: 1, unit_price: 500 }] },
      { issue_date: "2026-10-02", status: "paid", tax_rate: 10, invoice_lines: [{ qty: 1, unit_price: 500 }] },
    ];
    const s = basSummary(inv, [{ date: "2026-09-01", amount: 200, tax: 20 }], "2026-07-01", "2026-09-30");
    expect(s).toEqual({ g1: 1100, gst1A: 100, gst1B: 20, purchases: 200, netGst: 80 });
  });
});

describe("TPAR", () => {
  it("totals paid bills per contractor within the FY", () => {
    const rows = tparRows([
      { paid_at: "2026-01-10", amount: 1000, tax: 100, supplier: { name: "Sparky Sub", abn: "111" } },
      { paid_at: "2026-03-10", amount: 500, tax: 50, supplier: { name: "Sparky Sub", abn: "111" } },
      { paid_at: "2026-07-10", amount: 999, tax: 0, supplier: { name: "Sparky Sub", abn: "111" } },
      { paid_at: null, amount: 50, tax: 5, supplier: { name: "Unpaid", abn: "222" } },
    ], 2026);
    expect(rows).toEqual([{ name: "Sparky Sub", abn: "111", gross: 1650, gst: 150 }]);
  });
});

describe("exports", () => {
  it("Xero rows use GST on Income for taxed invoices", () => {
    const r = xeroInvoiceRows([{ invoice_no: 7, issue_date: "2026-10-01", due_date: null, tax_rate: 10, client: { name: "Ann", email: null }, invoice_lines: [{ description: "Labour", qty: 2, unit_price: 90 }] }]);
    expect(r[0]).toMatchObject({ "*InvoiceNumber": "INV-7", "*DueDate": "2026-10-01", "*TaxType": "GST on Income", "*Quantity": 2 });
  });
  it("BPAY reference gets a Luhn check digit", () => expect(bpayRef(1234)).toBe("12344"));
});

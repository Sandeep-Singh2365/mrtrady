import { describe, expect, it } from "vitest";
import { lineAmounts, mergeBrand, paymentSlip, taxIdLabel } from "@/lib/docLayout";

const biz = { name: "Splash Plumbing", bank_name: "CBA", bank_account_name: "Splash Pty Ltd", bsb: "062-000", account_no: "12345678", payment_terms_days: 14 };

describe("printed document rules", () => {
  it("splits a line into ex-GST, 10% GST and total", () => {
    expect(lineAmounts(2, 55, 10)).toEqual({ ex: 110, gst: 11, total: 121 });
  });
  it("uses 15% for NZ lines", () => {
    expect(lineAmounts(1, 100, 15)).toEqual({ ex: 100, gst: 15, total: 115 });
  });
  it("labels the tax id ABN in AU and GST No. in NZ", () => {
    expect(taxIdLabel("AU")).toBe("ABN");
    expect(taxIdLabel("NZ")).toBe("GST No.");
  });
  it("payment slip shows only filled-in bank fields", () => {
    const s = paymentSlip({ ...biz, account_no: "" }, { number: "INV-1004", docNo: 1004 });
    expect(s?.bank.map((r) => r.label)).toEqual(["Bank", "Account name", "BSB"]);
    expect(s?.payid).toBeUndefined();
    expect(s?.bpay).toBeUndefined();
  });
  it("payment slip quotes the invoice number as the reference", () => {
    expect(paymentSlip(biz, { number: "INV-1004", docNo: 1004 })?.terms).toContain("INV-1004");
  });
  it("adds BPAY with a check-digit reference when a biller code is set", () => {
    expect(paymentSlip({ ...biz, bpay_biller: "123456" }, { number: "INV-1004", docNo: 1004 })?.bpay).toEqual({ biller: "123456", crn: "10041" });
  });
  it("no slip when no payment method is filled in or it is switched off", () => {
    expect(paymentSlip({ name: "X" }, { number: "INV-1" })).toBeNull();
    expect(paymentSlip({ ...biz, show_payment_slip: false }, { number: "INV-1" })).toBeNull();
  });
  it("a division's own ABN and name replace the business letterhead", () => {
    const m = mergeBrand({ ...biz, abn: "11 111 111 111" }, { name: "Splash Solar", abn: "22 222 222 222" });
    expect(m.name).toBe("Splash Solar");
    expect(m.abn).toBe("22 222 222 222");
    expect(m.bsb).toBe("062-000");
  });
});

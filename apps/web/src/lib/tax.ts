// AU/NZ tax reporting helpers: BAS/GST summary, TPAR, and accounting-software CSV exports.
import { calcTotals, type Line } from "@mrtrady/domain/money";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Australian financial year (1 July – 30 June) that a date falls in, named by its end year. */
export function financialYear(d: Date) {
  return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear();
}
export function fyRange(fy: number) {
  return { from: `${fy - 1}-07-01`, to: `${fy}-06-30` };
}
/** Quarter ranges for BAS (Jul–Sep, Oct–Dec, Jan–Mar, Apr–Jun). */
export function basQuarters(fy: number) {
  return [
    { label: "Q1 Jul–Sep", from: `${fy - 1}-07-01`, to: `${fy - 1}-09-30` },
    { label: "Q2 Oct–Dec", from: `${fy - 1}-10-01`, to: `${fy - 1}-12-31` },
    { label: "Q3 Jan–Mar", from: `${fy}-01-01`, to: `${fy}-03-31` },
    { label: "Q4 Apr–Jun", from: `${fy}-04-01`, to: `${fy}-06-30` },
  ];
}

type Inv = { issue_date: string; status: string; tax_rate: number | string; discount?: number | string | null; invoice_lines: Line[] };
type Cost = { date: string; amount: number | string; tax: number | string };

/** BAS summary for a period: G1 total sales (incl GST), 1A GST on sales, 1B GST on purchases. Accrual basis, voids and drafts excluded. */
export function basSummary(invoices: Inv[], costs: Cost[], from: string, to: string) {
  let g1 = 0, a1 = 0, b1 = 0, purchases = 0;
  for (const i of invoices) {
    if (i.status === "void" || i.status === "draft" || i.issue_date < from || i.issue_date > to) continue;
    const t = calcTotals(i.invoice_lines, i.tax_rate, i.discount ?? 0);
    g1 += t.total; a1 += t.tax;
  }
  for (const c of costs) {
    if (c.date < from || c.date > to) continue;
    purchases += Number(c.amount || 0); b1 += Number(c.tax || 0);
  }
  return { g1: r2(g1), gst1A: r2(a1), gst1B: r2(b1), purchases: r2(purchases), netGst: r2(a1 - b1) };
}

type Bill = { paid_at: string | null; amount: number | string; tax: number | string; supplier: { name: string; abn: string | null } | null };

/** TPAR rows: total paid (incl GST) and GST per contractor for payments made in the financial year. */
export function tparRows(bills: Bill[], fy: number) {
  const { from, to } = fyRange(fy);
  const map = new Map<string, { name: string; abn: string; gross: number; gst: number }>();
  for (const b of bills) {
    if (!b.paid_at || b.paid_at < from || b.paid_at > to || !b.supplier) continue;
    const k = b.supplier.abn || b.supplier.name;
    const row = map.get(k) ?? { name: b.supplier.name, abn: b.supplier.abn ?? "", gross: 0, gst: 0 };
    row.gross = r2(row.gross + Number(b.amount || 0) + Number(b.tax || 0));
    row.gst = r2(row.gst + Number(b.tax || 0));
    map.set(k, row);
  }
  return [...map.values()].sort((a, b) => b.gross - a.gross);
}

type XInv = { invoice_no: number; issue_date: string; due_date: string | null; tax_rate: number | string; client: { name: string; email: string | null } | null; invoice_lines: { description: string; qty: number | string; unit_price: number | string }[] };

/** Sales invoice rows in Xero's import format (also accepted by MYOB/QuickBooks CSV importers with column mapping). */
export function xeroInvoiceRows(invoices: XInv[], prefix = "INV-", accountCode = "200") {
  return invoices.flatMap((i) =>
    i.invoice_lines.map((l) => ({
      "*ContactName": i.client?.name ?? "Cash sale",
      EmailAddress: i.client?.email ?? "",
      "*InvoiceNumber": `${prefix}${i.invoice_no}`,
      "*InvoiceDate": i.issue_date,
      "*DueDate": i.due_date ?? i.issue_date,
      Description: l.description,
      "*Quantity": Number(l.qty),
      "*UnitAmount": Number(l.unit_price),
      "*AccountCode": accountCode,
      "*TaxType": Number(i.tax_rate) > 0 ? "GST on Income" : "GST Free Income",
    })),
  );
}

/** Australian BPAY-style customer reference: digits with a Luhn (MOD10V01) check digit. */
export function bpayRef(n: number | string) {
  const digits = String(n).replace(/\D/g, "");
  let sum = 0;
  [...digits].reverse().forEach((c, i) => {
    let d = Number(c);
    if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  });
  return digits + String((10 - (sum % 10)) % 10);
}

// Pure rules for printed quotes/invoices (AU/NZ tax invoice layout): brand merging, tax id label,
// per-line GST and the "How to pay" slip. Rendering lives in DocEditor; this file has no React.
import { bpayRef } from "@/lib/tax";

export type DocBusiness = {
  name: string; legal_name?: string | null | undefined; abn?: string | null | undefined; gst_registered?: boolean | null | undefined;
  address?: string | null | undefined; phone?: string | null | undefined; email?: string | null | undefined; website?: string | null | undefined;
  logo_url?: string | null | undefined; brand_color?: string | null | undefined; country?: string | null | undefined;
  bank_name?: string | null | undefined; bank_account_name?: string | null | undefined; bsb?: string | null | undefined; account_no?: string | null | undefined;
  payid?: string | null | undefined; bpay_biller?: string | null | undefined; payment_details?: string | null | undefined;
  payment_terms_days?: number | null | undefined; doc_footer?: string | null | undefined; terms?: string | null | undefined; show_payment_slip?: boolean | null | undefined;
};
export type DocDivision = { name: string; abn?: string | null | undefined; phone?: string | null | undefined; email?: string | null | undefined; logo_url?: string | null | undefined; brand_color?: string | null | undefined; payment_details?: string | null } | undefined;

const has = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

/** A division (brand) overrides the business letterhead where it has its own value. */
export function mergeBrand(b: DocBusiness, d?: DocDivision | null): DocBusiness {
  if (!d) return b;
  return {
    ...b, name: d.name || b.name,
    abn: has(d.abn) ? d.abn : b.abn, phone: has(d.phone) ? d.phone : b.phone, email: has(d.email) ? d.email : b.email,
    logo_url: has(d.logo_url) ? d.logo_url : b.logo_url, brand_color: has(d.brand_color) ? d.brand_color : b.brand_color,
    payment_details: has(d.payment_details) ? d.payment_details : b.payment_details,
  };
}

/** "ABN" in Australia, "GST No." in New Zealand. */
export const taxIdLabel = (country?: string | null) => (country === "NZ" ? "GST No." : "ABN");

/** Line amounts split into ex-GST, GST and line total (2dp). */
export function lineAmounts(qty: number | string, unitPrice: number | string, taxRate: number | string) {
  const ex = Math.round(Number(qty || 0) * Number(unitPrice || 0) * 100) / 100;
  const gst = Math.round(ex * Number(taxRate || 0)) / 100;
  return { ex, gst, total: Math.round((ex + gst) * 100) / 100 };
}

export type SlipRow = { label: string; value: string };
export type PaymentSlip = { reference: string; amount?: number | undefined; terms?: string | undefined; bank: SlipRow[]; payid?: string | undefined; bpay?: { biller: string; crn: string } | undefined; cardLink?: string | undefined; other?: string | undefined };

/** The "How to pay" slip: only filled-in methods appear; null when there's nothing to show. */
export function paymentSlip(b: DocBusiness, opts: { number: string; docNo?: number | string; amount?: number; dueDate?: string | null; cardLink?: string | null }): PaymentSlip | null {
  if (b.show_payment_slip === false) return null;
  const bank: SlipRow[] = [];
  if (has(b.bank_name)) bank.push({ label: "Bank", value: b.bank_name });
  if (has(b.bank_account_name)) bank.push({ label: "Account name", value: b.bank_account_name });
  if (has(b.bsb)) bank.push({ label: "BSB", value: b.bsb });
  if (has(b.account_no)) bank.push({ label: "Account no.", value: b.account_no });
  const bpay = has(b.bpay_biller) && opts.docNo != null && String(opts.docNo).replace(/\D/g, "") ? { biller: b.bpay_biller, crn: bpayRef(opts.docNo) } : undefined;
  const payid = has(b.payid) ? b.payid : undefined;
  const cardLink = has(opts.cardLink) ? opts.cardLink : undefined;
  const other = !bank.length && has(b.payment_details) ? b.payment_details : undefined;
  if (!bank.length && !bpay && !payid && !cardLink && !other) return null;
  const days = b.payment_terms_days;
  const terms = `${days ? `Payment due within ${days} days${opts.dueDate ? ` (by ${opts.dueDate})` : ""}. ` : opts.dueDate ? `Payment due by ${opts.dueDate}. ` : ""}Please use ${opts.number} as your payment reference.`;
  return { reference: opts.number, amount: opts.amount, terms, bank, payid, bpay, cardLink, other };
}

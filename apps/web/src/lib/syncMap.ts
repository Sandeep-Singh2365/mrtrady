// Pure mapping from Mr Trady records to accounting-system payloads (Xero, QuickBooks, MYOB). Tested.
export type SyncInvoice = { id: string; invoice_no: number; issue_date: string | null; due_date: string | null; tax_rate: number; discount: number | null; prefix?: string | null };
export type SyncLine = { description: string; qty: number; unit_price: number };
export type SyncSettings = { sales_account?: string; bank_account?: string; tax_type?: string; qbo_item_id?: string; myob_account_uid?: string; myob_tax_uid?: string };

export const invoiceNumber = (inv: SyncInvoice) => `${inv.prefix ?? "INV-"}${inv.invoice_no}`;

/** Lines are entered ex-GST; a whole-invoice discount (%) is applied to each line. */
export function netLines(inv: SyncInvoice, lines: SyncLine[]) {
  const f = 1 - Math.min(100, Math.max(0, inv.discount ?? 0)) / 100;
  return lines.map((l) => ({ ...l, unit_price: Math.round(l.unit_price * f * 100) / 100 }));
}

export function toXeroInvoice(inv: SyncInvoice, lines: SyncLine[], contactId: string, s: SyncSettings) {
  return {
    Type: "ACCREC",
    Contact: { ContactID: contactId },
    InvoiceNumber: invoiceNumber(inv),
    Reference: `Mr Trady ${inv.id.slice(0, 8)}`,
    Date: inv.issue_date,
    DueDate: inv.due_date ?? inv.issue_date,
    LineAmountTypes: "Exclusive",
    Status: "AUTHORISED",
    LineItems: netLines(inv, lines).map((l) => ({ Description: l.description, Quantity: l.qty, UnitAmount: l.unit_price, AccountCode: s.sales_account || "200", TaxType: inv.tax_rate > 0 ? s.tax_type || "OUTPUT" : "EXEMPTOUTPUT" })),
  };
}

export function toQboInvoice(inv: SyncInvoice, lines: SyncLine[], customerId: string, s: SyncSettings) {
  return {
    DocNumber: invoiceNumber(inv),
    TxnDate: inv.issue_date,
    DueDate: inv.due_date ?? inv.issue_date,
    CustomerRef: { value: customerId },
    GlobalTaxCalculation: "TaxExcluded",
    Line: netLines(inv, lines).map((l) => ({ DetailType: "SalesItemLineDetail", Amount: Math.round(l.qty * l.unit_price * 100) / 100, Description: l.description, SalesItemLineDetail: { ItemRef: { value: s.qbo_item_id || "1" }, Qty: l.qty, UnitPrice: l.unit_price } })),
  };
}

export function toMyobInvoice(inv: SyncInvoice, lines: SyncLine[], customerUid: string, s: SyncSettings) {
  if (!s.myob_account_uid || !s.myob_tax_uid) throw new Error("Choose your MYOB income account and GST code in the sync settings first");
  return {
    Number: invoiceNumber(inv),
    Date: inv.issue_date,
    Customer: { UID: customerUid },
    IsTaxInclusive: false,
    Lines: netLines(inv, lines).map((l) => ({ Type: "Transaction", Description: l.description, Total: Math.round(l.qty * l.unit_price * 100) / 100, Account: { UID: s.myob_account_uid }, TaxCode: { UID: s.myob_tax_uid } })),
  };
}

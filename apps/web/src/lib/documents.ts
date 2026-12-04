// Document strategies: everything that differs between quotes, invoices, purchase orders, credit notes
// and variations lives in one entry here. Shared screens (DocEditor, printing, totals) ask the strategy
// instead of branching on the document type.
import { calcTotals, type Line } from "@mrtrady/domain/money";
import type { DocKind } from "@mrtrady/domain/stateMachines";

export type TaxRule = { id: string; label: string; rate: number };
/** Pluggable tax rules; a business picks one (or uses its settings rate). */
export const TAX_RULES: Record<string, TaxRule> = {
  gst_au: { id: "gst_au", label: "GST (AU) 10%", rate: 10 },
  gst_nz: { id: "gst_nz", label: "GST (NZ) 15%", rate: 15 },
  tax_free: { id: "tax_free", label: "No tax", rate: 0 },
};

export type DocumentType = "quote" | "invoice" | "purchase_order" | "credit_note" | "variation";

export type DocumentStrategy = {
  type: DocumentType;
  title: string;            // heading printed on the document
  numberPrefix: string;     // shown before the document number
  linesTable: "quote_lines" | "invoice_lines" | "po_lines" | null;
  priceField: "unit_price" | "unit_cost";
  statusKind: DocKind | null; // allowed status moves (stateMachines.ts)
  showPaymentSlip: boolean;   // print how-to-pay details
  sign: 1 | -1;               // credit notes reduce what the client owes
  totals: (lines: Line[], taxRate: number | string, discount?: number | string) => ReturnType<typeof calcTotals>;
};

const standard = (lines: Line[], taxRate: number | string, discount: number | string = 0) => calcTotals(lines, taxRate, discount);

export const DOCUMENTS: Record<DocumentType, DocumentStrategy> = {
  quote: { type: "quote", title: "Quote", numberPrefix: "Q-", linesTable: "quote_lines", priceField: "unit_price", statusKind: "quote", showPaymentSlip: false, sign: 1, totals: standard },
  invoice: { type: "invoice", title: "Tax Invoice", numberPrefix: "INV-", linesTable: "invoice_lines", priceField: "unit_price", statusKind: "invoice", showPaymentSlip: true, sign: 1, totals: standard },
  purchase_order: { type: "purchase_order", title: "Purchase Order", numberPrefix: "PO-", linesTable: "po_lines", priceField: "unit_cost", statusKind: "purchase_order", showPaymentSlip: false, sign: 1, totals: standard },
  credit_note: { type: "credit_note", title: "Adjustment Note", numberPrefix: "CN-", linesTable: null, priceField: "unit_price", statusKind: null, showPaymentSlip: false, sign: -1, totals: standard },
  variation: { type: "variation", title: "Variation", numberPrefix: "VAR-", linesTable: null, priceField: "unit_price", statusKind: null, showPaymentSlip: false, sign: 1, totals: standard },
};

export const documentStrategy = (t: DocumentType) => DOCUMENTS[t];

// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/payments.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const paymentsRepo = {
  removePayment: async (id: string) => unwrap(await db.from("payments").delete().eq("id", id)),
  removeCredit: async (id: string) => unwrap(await db.from("credit_notes").delete().eq("id", id)),
  addCredit: async (invoiceId: string, amount: number, reason: string) => unwrap(await db.from("credit_notes").insert({ invoice_id: invoiceId, amount, reason: reason || null })),
};

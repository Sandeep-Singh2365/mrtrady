// Client stubs. The implementation runs in the API: apps/api/src/app/lib/payments.functions.ts
// (served at /api/fn/payments.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/payments.functions";

export const paymentsEnabled = serverFn<typeof impl.paymentsEnabled>("payments.paymentsEnabled", "GET");
export const payInvoice = serverFn<typeof impl.payInvoice>("payments.payInvoice", "POST");
export const payQuoteDeposit = serverFn<typeof impl.payQuoteDeposit>("payments.payQuoteDeposit", "POST");
